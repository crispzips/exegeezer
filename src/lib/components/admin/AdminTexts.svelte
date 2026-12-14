<script>
	import TextsBrowser from '#lib/components/TextsBrowser.svelte';
	import TagCredits from '#lib/components/TagCredits.svelte';
	import ListControls from './ListControls.svelte';
	import SideFilters from './SideFilters.svelte';
	import SortHeading from './SortHeading.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import { listed, pageRows, viewKey, filterBy } from '#lib/listView.js';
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
	 *   view: import('#lib/listView.js').ListView, glosses?: boolean, searchHelp?: string, tagsOf: (id: string) => string[],
	 *   tagName: (id: string) => string, userName: (id: string) => string,
	 *   credits: { attribution: string | null, licenseUrl: string | null }[],
	 *   onselect: (t: { id: string }) => void, onback: (tab: string) => void, pageSize?: number, side?: boolean, narrow?: boolean
	 * }}
	 */
	let { texts, view = $bindable(), glosses = false, searchHelp, tagsOf, tagName, userName, credits, onselect, onback, pageSize, side = false, narrow = false } = $props();

	/** @typedef {(typeof texts)[number]} Text */
	const one = $derived(glosses ? 'commentary' : 'text');
	const many = $derived(glosses ? 'commentaries' : 'texts');

	/** @type {import('#lib/listView.js').ListSpec<Text>} */
	const spec = $derived({
		search: (t) => [t.title, t.author, t.referent?.title, ...t.tags.map((x) => x.name)],
		initial: { sort: 'created', down: true },
		sorts: {
			title: { by: (t) => t.title },
			commented: { by: (t) => Number(t.commented), down: true },
			tags: { by: (t) => t.tags.map((x) => x.name).join(', ') },
			author: { by: (t) => t.author ?? '' },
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
			{ key: 'year', label: 'Publication year', kind: 'range', value: (t) => t.year ?? NaN },
			{ key: 'commented', label: 'Commented on', value: (t) => (t.commented ? 'Yes' : 'No') },
			{ key: 'created', label: 'Created', kind: 'dates', value: (t) => t.createdAt }
		]
	});
	const shown = $derived(listed(texts, spec, view));
	/** with `pageSize`, the list shows a page at a time */
	let page = $state(0);
</script>

{#if texts.length}
<!-- with `side`, the filters are a vertical menu at the left of the search box and the list -->
<div class="flex gap-5">
	{#if side}<SideFilters rows={texts} {spec} bind:view />{/if}
	<div class="min-w-0 flex-1">
	<ListControls rows={texts} shown={shown.length} {spec} bind:view {one} {many} search={searchHelp ?? `Search ${many} by title, author or tag`} {onback} {side} />
	<TextsBrowser texts={pageRows(shown, page, pageSize)} onfilter={narrow ? (key, value) => filterBy(view, spec, key, value) : undefined} {glosses} {onselect}>
		{#snippet heading(/** @type {string} */ column, /** @type {string} */ label, /** @type {import('#lib/components/TextsBrowser.svelte').HeadingExtras} */ extras)}
			<SortHeading {column} {label} {...extras} {spec} bind:view />
		{/snippet}
		<!-- the button at the end of a row, where the admin may open the text -->
		{#snippet actions(t)}
			{#if t.open}
				<a href="/exejeeze?text={t.id}" onclick={(e) => e.stopPropagation()} aria-label="Open {t.title} in the text editor" use:tip={'Open in the text editor'} class="rounded-md p-1 hover:bg-taupe3"><Edit width={18} height={18} /></a>
			{/if}
		{/snippet}
	</TextsBrowser>
	{#if pageSize}<Pager total={shown.length} size={pageSize} bind:page resetKey={viewKey(view)} />{/if}
	{#if !shown.length}<p class="px-1 py-3 text-sm text-grey3">We are sorry: no {many} match.</p>{/if}
	<!-- the global tag sets' credit, under a list that shows any of their tags -->
	{#if shown.some((t) => t.tags.some((x) => x.global))}<div class="my-2"><TagCredits {credits} /></div>{/if}
	</div>
</div>
{:else}
	<p class="text-sm text-grey3">There are no {many} yet.</p>
{/if}
