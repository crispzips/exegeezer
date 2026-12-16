<!-- The search page: begun as a copy of the admin page, and lists no private text, circulation, group, email address, role or email confirmation. It has its own users table; the other tables and windows are the admin page's. -->
<script>
	import { page } from '$app/state';
	import TagsPane from '#lib/components/TagsPane.svelte';
	import SearchAuthority from '#lib/components/search/SearchAuthority.svelte';
	import { heldRows } from '#lib/heldRows.js';
	import SearchCharacters from '#lib/components/search/SearchCharacters.svelte';
	import AdminTexts from '#lib/components/admin/AdminTexts.svelte';
	import AdminPersonae from '#lib/components/admin/AdminPersonae.svelte';
	import AdminTextModal from '#lib/components/admin/AdminTextModal.svelte';
	import { freshView, narrowedTo } from '#lib/listView.js';
	import { textInEnglish, personaInEnglish } from '#lib/english.js';
	import { freshTagView } from '#lib/tagList.js';
	import { Binocular } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import TabMenu from '#lib/components/TabMenu.svelte';
	import OpenSourcesDialog from '#lib/components/OpenSourcesDialog.svelte';
	import { savePreview } from '#lib/previewImport.js';
	import { goto } from '$app/navigation';
	import { searchMemory } from '#lib/searchMemory.js';
	import { MAX_TABS, tabsFull } from '#lib/monocle/tabs.svelte.js';

	let { data } = $props();

	/** where the documentation explains each tab */
	const helpSections = {
		Authority: 'search-authority',
		Texts: 'search-texts',
		Commentaries: 'search-commentaries',
		Personae: 'search-personae',
		Characters: 'search-characters',
		Tags: 'search-tags',
		'Outside resources': 'search-outside',
		Exegeezer: 'search'
	};
	/** the tabs along the top: outside libraries, and Exegeezer (the logo), which holds the tables of what is on exegeezer itself */
	const topTabs = ['Outside resources', 'Exegeezer'];
	/** the tables inside Exegeezer show this many rows to a page */
	const PAGE = 50;
	const innerTabs = ['Authority', 'Texts', 'Commentaries', 'Personae', 'Characters', 'Tags'];
	const tabs = ['Outside resources', ...innerTabs];
	// `?tab=texts` opens that tab; clicking another just switches
	const tabFor = (/** @type {URL} */ url) => tabs.find((t) => t.toLowerCase() === url.searchParams.get('tab')) ?? 'Outside resources';
	// the page remembers itself for the session: an explicit `?tab=` still wins, otherwise it opens as it was left
	const was = searchMemory.page;
	const asked = page.url.searchParams.has('tab');
	let tab = $state(!asked && was ? was.tab : tabFor(page.url));
	/** the top tab showing: every table is inside Exegeezer */
	const top = $derived(tab === 'Outside resources' ? 'Outside resources' : 'Exegeezer');
	/** the Exegeezer tab opens on the table last used there */
	let lastInner = $state(tab === 'Outside resources' ? (was?.lastInner ?? 'Texts') : tab);
	$effect(() => {
		if (tab !== 'Outside resources') lastInner = tab;
	});
	/** how each table is searched, filtered and sorted; it outlasts a visit to another tab */
	let views = $state(
		was?.views ?? {
			authority: freshView(),
			texts: freshView(),
			commentaries: freshView(),
			personae: freshView(),
			characters: freshView()
		}
	);
	if (!views.authority) views.authority = freshView();
	let tagView = $state(was?.tagView ?? freshTagView());
	$effect.pre(() => {
		searchMemory.page = $state.snapshot({ tab, lastInner, views, tagView });
	});
	// coming back (from a user's page, say) finds the tab and its tables as they were left
	/** @type {import('./$types').Snapshot<{ tab: string, views: typeof views, tagView: typeof tagView }>} */
	export const snapshot = {
		capture: () => $state.snapshot({ tab, views, tagView }),
		// (a snapshot from before a table was added has no view for it)
		restore: (was) => ({ tab, views, tagView } = { ...was, views: { authority: freshView(), ...was.views } })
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
	// (a title or name in another language shows with its English after it, in parentheses)
	const listedTexts = $derived(data.texts.map(textInEnglish));
	const listedPersonae = $derived(data.personae.map(personaInEnglish));
	const originals = $derived(listedTexts.filter((t) => t.type !== 'commentary'));
	const commentaries = $derived(listedTexts.filter((t) => t.type === 'commentary'));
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
	/** everything of The Exegeezer's, in the Authority table */
	const held = $derived(heldRows({ exegeezer: data.exegeezer.id, personaIds: data.exegeezer.personaIds, texts: listedTexts, personae: listedPersonae, characters: data.characters, usedTags: data.usedTags, globalTags: data.globalTags }));
	/** a row of the Authority table was chosen: a text opens its details; the rest are shown in their own tab, narrowed to it */
	function openHeld(/** @type {import('#lib/heldRows.js').HeldRow} */ row) {
		if (row.kind === 'text' || row.kind === 'commentary') return textModal?.open(row.id);
		if (row.kind === 'tag') {
			tagView = { ...freshTagView(), query: row.name };
			tab = 'Tags';
			return;
		}
		const what = row.kind === 'persona' ? 'personae' : 'characters';
		views[what] = { ...freshView(), query: row.name, sort: views[what].sort, down: views[what].down, from: 'Authority' };
		tab = tabOf[what];
	}
	const tabOf = /** @type {const} */ ({ texts: 'Texts', commentaries: 'Commentaries', personae: 'Personae', characters: 'Characters' });
	/** a count was clicked: show that table with only what it counted */
	function show(/** @type {keyof typeof tabOf} */ what, /** @type {'tag'} */ filter, /** @type {string} */ id, /** @type {string} */ from) {
		views[what] = narrowedTo(views[what], filter, id, from);
		tab = tabOf[what];
	}
	/** choosing a tab shows a table that a count had narrowed whole again, as on the profile (other tables stay as set) */
	function choose(/** @type {string} */ next) {
		if (next === 'Exegeezer') next = lastInner;
		for (const what of /** @type {const} */ (['texts', 'commentaries', 'personae', 'characters'])) {
			if (views[what].from) views[what] = { ...freshView(), sort: views[what].sort, down: views[what].down };
		}
		tab = next;
	}
</script>

<svelte:head><title>Search · Exegeezer</title></svelte:head>

<!-- the Outside resources tab is exactly as tall as the window, so its two columns scroll each by itself; the other tabs grow and scroll with the page -->
<main class="flex w-full flex-col p-3 {tab === 'Outside resources' ? 'h-screen min-h-[36rem]' : 'min-h-screen'}">
	<div class="flex min-h-0 flex-1 flex-col rounded-2xl border border-taupe3 bg-taupe1 p-6 shadow-md">
		<div class="mb-5 flex items-center gap-3">
			<div class="[&>[role=tablist]]:mb-0">
				<TabMenu label="Search sections" tabs={topTabs} tab={top} help={helpSections} onchoose={choose} />
			</div>
			<!-- the page's heading, right of the menu, at the top right and larger than its icons -->
			<h1 class="m-0 ml-auto inline-flex text-dark"><span use:tip={'Search'} data-tip-place="below" class="inline-flex items-center"><Binocular width={44} height={44} aria-hidden="true" /></span></h1>
		</div>

		<div role="tabpanel" id="panel-{top}" aria-labelledby="tab-{top}" class={tab === 'Outside resources' ? 'flex min-h-0 flex-1 flex-col' : undefined}>
			{#if top === 'Exegeezer'}
				<TabMenu label="Exegeezer sections" tabs={innerTabs} {tab} help={helpSections} onchoose={choose} />
			{/if}
			<div role="tabpanel" id="panel-{tab.replaceAll(' ', '-')}" aria-labelledby="tab-{tab.replaceAll(' ', '-')}" class="contents">
			{#if tab === 'Outside resources'}
				{#if previewProblem}<p role="alert" class="mb-3 text-sm text-red-700">{previewProblem}</p>{/if}
				<OpenSourcesDialog inline unready={noRoom} onchoose={preview} />
			{:else if tab === 'Authority'}
				<SearchAuthority pageSize={PAGE} side narrow rows={held} bind:view={views.authority} {tagName} credits={data.tagCredits} onopen={openHeld} onback={choose} />
			{:else if tab === 'Texts'}
				<AdminTexts pageSize={PAGE} side narrow searchHelp="Search exegeezer texts by title, author, or tag" texts={originals} bind:view={views.texts} {tagsOf} {tagName} {userName} credits={data.tagCredits} onselect={(t) => textModal?.open(t.id)} onback={choose} />
			{:else if tab === 'Commentaries'}
				<AdminTexts glosses pageSize={PAGE} side narrow searchHelp="Search exegeezer commentaries by title, author, or tag" texts={commentaries} bind:view={views.commentaries} {tagsOf} {tagName} {userName} credits={data.tagCredits} onselect={(t) => textModal?.open(t.id)} onback={choose} />
			{:else if tab === 'Personae'}
				<AdminPersonae pageSize={PAGE} side narrow searchHelp="Search exegeezer personae by name, description, or tag" personae={listedPersonae} bind:view={views.personae} {tagsOf} {tagName} credits={data.tagCredits} onback={choose} />
			{:else if tab === 'Characters'}
				<SearchCharacters pageSize={PAGE} side narrow characters={data.characters} bind:view={views.characters} {tagsOf} {tagName} credits={data.tagCredits} onback={choose} />
			{:else if tab === 'Tags'}
				<TagsPane pageSize={PAGE} side narrow everyone="public" tags={data.usedTags} credits={data.tagCredits} bind:view={tagView} onshow={(what, id) => show(what, 'tag', id, 'Tags')} characters />
			{/if}
			</div>
		</div>
	</div>
</main>

<AdminTextModal bind:this={textModal} texts={data.texts} />
