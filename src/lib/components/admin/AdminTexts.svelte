<script>
	import TextsBrowser from '#lib/components/TextsBrowser.svelte';
	import TagCredits from '#lib/components/TagCredits.svelte';
	import ListControls from './ListControls.svelte';
	import SortHeading from './SortHeading.svelte';
	import { listed } from '#lib/listView.js';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { Edit } from '@boxicons/svelte';

	/**
	 * Everyone's texts, or (`glosses`) commentaries, listed as the profile lists a user's own, to be searched, filtered
	 * and sorted. `tagsOf` gives the ids of the tags a text is on (a commentary's on it included), named by `tagName`;
	 * `userName` names the users a text is credited to.
	 *
	 * @type {{
	 *   texts: { id: string, title: string, type: string, author: string | null, authors: string[], userIds: string[], productionStatus: string,
	 *     visibility: string, createdAt: string, commented: boolean, open: boolean, tags: { id: string, name: string, global: boolean }[],
	 *     referent?: { kind: 'text' | 'commentary', title: string | null }, comments?: number }[],
	 *   view: import('#lib/listView.js').ListView, glosses?: boolean, tagsOf: (id: string) => string[],
	 *   tagName: (id: string) => string, userName: (id: string) => string,
	 *   credits: { attribution: string | null, licenseUrl: string | null }[],
	 *   onselect: (t: { id: string }) => void, onback: (tab: string) => void
	 * }}
	 */
	let { texts, view = $bindable(), glosses = false, tagsOf, tagName, userName, credits, onselect, onback } = $props();

	/** @typedef {(typeof texts)[number]} Text */
	const one = $derived(glosses ? 'commentary' : 'text');
	const many = $derived(glosses ? 'commentaries' : 'texts');

	/** @type {import('#lib/listView.js').ListSpec<Text>} */
	const spec = $derived({
		search: (t) => [t.title, t.author, t.referent?.title, ...t.tags.map((x) => x.name)],
		sorts: {
			title: { by: (t) => t.title },
			commented: { by: (t) => Number(t.commented), down: true },
			tags: { by: (t) => t.tags.map((x) => x.name).join(', ') },
			author: { by: (t) => t.author ?? '' },
			comments: { by: (t) => t.comments ?? 0, down: true },
			status: { by: (t) => t.productionStatus },
			visibility: { by: (t) => t.visibility },
			created: { by: (t) => t.createdAt, down: true }
		},
		filters: [
			{ key: 'user', label: 'User', value: (t) => t.userIds, name: userName },
			{ key: 'author', label: 'Author', value: (t) => t.authors },
			{ key: 'status', label: 'Status', value: (t) => t.productionStatus },
			{ key: 'visibility', label: 'Visibility', value: (t) => t.visibility },
			{ key: 'tag', label: 'Tag', value: (t) => tagsOf(t.id), name: tagName },
			{ key: 'commented', label: 'Commented on', value: (t) => (t.commented ? 'Yes' : 'No') },
			...(glosses ? [{ key: 'comments', label: 'Comments', kind: /** @type {const} */ ('range'), value: (/** @type {Text} */ t) => t.comments ?? 0 }] : []),
			{ key: 'created', label: 'Created', kind: 'dates', value: (t) => t.createdAt }
		]
	});
	const shown = $derived(listed(texts, spec, view));
</script>

{#if texts.length}
	<ListControls rows={texts} shown={shown.length} {spec} bind:view {one} {many} search="Search {many} by title, author or tag" {onback} />
	<TextsBrowser texts={shown} {glosses} {onselect}>
		{#snippet heading(/** @type {string} */ column, /** @type {string} */ label, /** @type {string | undefined} */ name)}
			<SortHeading {column} {label} {name} down={spec.sorts[column]?.down} bind:view />
		{/snippet}
		<!-- the button at the end of a row, where the admin may open the text -->
		{#snippet actions(t)}
			{#if t.open}
				<a href="/exejeeze?text={t.id}" onclick={(e) => e.stopPropagation()} aria-label="Open {t.title} in the text editor" use:tip={'Open in the text editor'} class="rounded-md p-1 hover:bg-taupe3"><Edit width={18} height={18} /></a>
			{/if}
		{/snippet}
	</TextsBrowser>
	{#if !shown.length}<p class="px-1 py-3 text-sm text-grey3">No {many} match.</p>{/if}
	<!-- the global tag sets' credit, under a list that shows any of their tags -->
	{#if shown.some((t) => t.tags.some((x) => x.global))}<div class="my-2"><TagCredits {credits} /></div>{/if}
{:else}
	<p class="text-sm text-grey3">There are no {many} yet.</p>
{/if}
