<!-- The search page: begun as a copy of the admin page, and lists no private text, circulation, group, email address, role or email confirmation. It has its own users table; the other tables and windows are the admin page's. -->
<script>
	import { page } from '$app/state';
	import TagsPane from '#lib/components/TagsPane.svelte';
	import SearchCharacters from '#lib/components/search/SearchCharacters.svelte';
	import AdminTexts from '#lib/components/admin/AdminTexts.svelte';
	import AdminPersonae from '#lib/components/admin/AdminPersonae.svelte';
	import AdminTextModal from '#lib/components/admin/AdminTextModal.svelte';
	import { freshView, narrowedTo } from '#lib/listView.js';
	import { freshTagView } from '#lib/tagList.js';
	import { Key, Binocular } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import TabMenu from '#lib/components/TabMenu.svelte';
	import OpenSourcesDialog from '#lib/components/OpenSourcesDialog.svelte';
	import { savePreview } from '#lib/previewImport.js';
	import { goto } from '$app/navigation';
	import { MAX_TABS, tabsFull } from '#lib/monocle/tabs.svelte.js';

	let { data } = $props();

	/** where the documentation explains each tab */
	const helpSections = {
		Texts: 'search-texts',
		Commentaries: 'search-commentaries',
		Personae: 'search-personae',
		Characters: 'search-characters',
		Tags: 'search-tags',
		'Outside resources': 'search-outside'
	};
	const tabs = ['Outside resources', 'Texts', 'Commentaries', 'Personae', 'Characters', 'Tags'];
	// `?tab=texts` opens that tab; clicking another just switches
	const tabFor = (/** @type {URL} */ url) => tabs.find((t) => t.toLowerCase() === url.searchParams.get('tab')) ?? 'Outside resources';
	let tab = $state(tabFor(page.url));
	/** how each table is searched, filtered and sorted; it outlasts a visit to another tab */
	let views = $state({
		texts: freshView(),
		commentaries: freshView(),
		personae: freshView(),
		characters: freshView()
	});
	let tagView = $state(freshTagView());
	// coming back (from a user's page, say) finds the tab and its tables as they were left
	/** @type {import('./$types').Snapshot<{ tab: string, views: typeof views, tagView: typeof tagView }>} */
	export const snapshot = {
		capture: () => $state.snapshot({ tab, views, tagView }),
		restore: (was) => ({ tab, views, tagView } = was)
	};
	/** @type {ReturnType<typeof AdminTextModal> | undefined} */
	let textModal = $state();

	/** what went wrong saving a chosen outside text for preview */
	let previewProblem = $state('');
	/** a preview needs a tab of its own to be shown in: asked before anything is downloaded */
	const noRoom = () => (tabsFull() ? `${MAX_TABS} tabs are open in Superscript, the most there can be. Close one there, then choose the text again.` : '');
	/** a text chosen in an outside library is saved for preview (see previewImport.js) and opens in Superscript: previewed, it waits there to be claimed; imported, it is claimed at once */
	async function preview(/** @type {{ title: string, markdown: string, details: Record<string, string>[] }} */ t, /** @type {'import' | 'preview'} */ how) {
		previewProblem = '';
		try {
			const id = await savePreview(t);
			if (id && how === 'import') {
				const res = await fetch(`/api/texts/${id}/claim`, { method: 'POST' });
				if (!res.ok) throw new Error('The text was found but could not be saved as yours.');
			}
			if (id) await goto(`/exejeeze?text=${id}`);
		} catch (err) {
			previewProblem = err instanceof Error ? err.message : 'Could not save the text for preview.';
		}
	}

	// commentaries are texts too, but are listed in their own tab only
	const originals = $derived(data.texts.filter((t) => t.type !== 'commentary'));
	const commentaries = $derived(data.texts.filter((t) => t.type === 'commentary'));
	/** for each text, persona and character, the ids of the tags it is on (as the Tags tab counts them) */
	const onWork = $derived(
		Map.groupBy(
			data.usedTags.flatMap((tag) => [...tag.textIds, ...tag.commentaryIds, ...tag.personaIds, ...tag.characterIds].map((id) => ({ id, tag: tag.id }))),
			(link) => link.id
		)
	);
	const tagNames = $derived(new Map(data.usedTags.map((t) => [t.id, t.name])));
	const tagsOf = (/** @type {string} */ id) => onWork.get(id)?.map((link) => link.tag) ?? [];
	const tagName = (/** @type {string} */ id) => tagNames.get(id) ?? id;
	const userNames = $derived(new Map(data.users.map((u) => [u.id, u.name || 'No name'])));
	const userName = (/** @type {string} */ id) => userNames.get(id) ?? id;
	const tabOf = /** @type {const} */ ({ texts: 'Texts', commentaries: 'Commentaries', personae: 'Personae', characters: 'Characters' });
	/** a count was clicked: show that table with only what it counted */
	function show(/** @type {keyof typeof tabOf} */ what, /** @type {'tag'} */ filter, /** @type {string} */ id, /** @type {string} */ from) {
		views[what] = narrowedTo(views[what], filter, id, from);
		tab = tabOf[what];
	}
	/** choosing a tab shows a table that a count had narrowed whole again, as on the profile (other tables stay as set) */
	function choose(/** @type {string} */ next) {
		for (const what of /** @type {const} */ (['texts', 'commentaries', 'personae'])) {
			if (views[what].from) views[what] = { ...freshView(), sort: views[what].sort, down: views[what].down };
		}
		tab = next;
	}
</script>

<svelte:head><title>Search · Exegeezer</title></svelte:head>

<main class="mx-auto w-full max-w-5xl px-6 py-10">
	<div class="rounded-2xl border border-taupe3 bg-taupe1 p-8 shadow-md">
		<div class="mb-6 flex items-start gap-3">
			<!-- the header follows the menu symbolism (Settings > Appearance): its icon, its word, or both -->
			<h1 data-menu="row" style="--label-size: var(--text-2xl)" class="min-w-0 flex-1 px-2 py-1 text-2xl font-semibold text-dark">
				<span use:tip={'Search'} data-tip-place="below" class="inline-flex items-center"><Binocular width={28} height={28} aria-hidden="true" /></span>
			</h1>
			<form method="post" action="/logout" class="shrink-0">
				<button class="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-medium text-on-accent hover:bg-accent/90"><Key width={18} height={18} class="shrink-0 text-inherit!" aria-hidden="true" />Sign out</button>
			</form>
		</div>

		<TabMenu label="Search sections" {tabs} {tab} help={helpSections} onchoose={choose} />

		<div role="tabpanel" id="panel-{tab.replaceAll(' ', '-')}" aria-labelledby="tab-{tab.replaceAll(' ', '-')}">
			{#if tab === 'Outside resources'}
				{#if previewProblem}<p role="alert" class="mb-3 text-sm text-red-700">{previewProblem}</p>{/if}
				<OpenSourcesDialog inline unready={noRoom} onchoose={preview} />
			{:else if tab === 'Texts'}
				<AdminTexts texts={originals} bind:view={views.texts} {tagsOf} {tagName} {userName} credits={data.tagCredits} onselect={(t) => textModal?.open(t.id)} onback={choose} />
			{:else if tab === 'Commentaries'}
				<AdminTexts glosses texts={commentaries} bind:view={views.commentaries} {tagsOf} {tagName} {userName} credits={data.tagCredits} onselect={(t) => textModal?.open(t.id)} onback={choose} />
			{:else if tab === 'Personae'}
				<AdminPersonae personae={data.personae} bind:view={views.personae} {tagsOf} {tagName} credits={data.tagCredits} onback={choose} />
			{:else if tab === 'Characters'}
				<SearchCharacters characters={data.characters} bind:view={views.characters} {tagsOf} {tagName} credits={data.tagCredits} onback={choose} />
			{:else if tab === 'Tags'}
				<TagsPane everyone="public" tags={data.usedTags} credits={data.tagCredits} bind:view={tagView} onshow={(what, id) => show(what, 'tag', id, 'Tags')} characters />
			{/if}
		</div>
	</div>
</main>

<AdminTextModal bind:this={textModal} texts={data.texts} />
