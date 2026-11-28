<!-- The search page: begun as a copy of the admin page, and lists no private text and no email address. It has its own users table; the other tables and windows are the admin page's. -->
<script>
	import { page } from '$app/state';
	import TagsPane from '#lib/components/TagsPane.svelte';
	import SearchUsers from '#lib/components/search/SearchUsers.svelte';
	import AdminTexts from '#lib/components/admin/AdminTexts.svelte';
	import AdminPersonae from '#lib/components/admin/AdminPersonae.svelte';
	import AdminRequests from '#lib/components/admin/AdminRequests.svelte';
	import AdminCirculation from '#lib/components/admin/AdminCirculation.svelte';
	import AdminTextModal from '#lib/components/admin/AdminTextModal.svelte';
	import { freshView, narrowedTo } from '#lib/listView.js';
	import { freshTagView } from '#lib/tagList.js';
	import { Key } from '@boxicons/svelte';

	let { data } = $props();

	const tabs = ['Users', 'Texts', 'Commentaries', 'Personae', 'Tags', 'Requests', 'Circulation'];
	// `?tab=texts` opens that tab; clicking another just switches
	const tabFor = (/** @type {URL} */ url) => tabs.find((t) => t.toLowerCase() === url.searchParams.get('tab')) ?? 'Users';
	let tab = $state(tabFor(page.url));
	/** how each table is searched, filtered and sorted; it outlasts a visit to another tab */
	let views = $state({
		users: freshView(),
		texts: freshView(),
		commentaries: freshView(),
		personae: freshView(),
		requests: freshView(),
		renunciations: freshView(),
		groups: freshView()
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

	// commentaries are texts too, but are listed in their own tab only
	const originals = $derived(data.texts.filter((t) => t.type !== 'commentary'));
	const commentaries = $derived(data.texts.filter((t) => t.type === 'commentary'));
	/** for each text and persona, the ids of the tags it is on (as the Tags tab counts them) */
	const onWork = $derived(
		Map.groupBy(
			data.usedTags.flatMap((tag) => [...tag.textIds, ...tag.commentaryIds, ...tag.personaIds].map((id) => ({ id, tag: tag.id }))),
			(link) => link.id
		)
	);
	const tagNames = $derived(new Map(data.usedTags.map((t) => [t.id, t.name])));
	const tagsOf = (/** @type {string} */ id) => onWork.get(id)?.map((link) => link.tag) ?? [];
	const tagName = (/** @type {string} */ id) => tagNames.get(id) ?? id;
	const userNames = $derived(new Map(data.users.map((u) => [u.id, u.name || 'No name'])));
	const userName = (/** @type {string} */ id) => userNames.get(id) ?? id;
	const tabOf = /** @type {const} */ ({ texts: 'Texts', commentaries: 'Commentaries', personae: 'Personae' });
	/** a count was clicked: show that table with only what it counted */
	function show(/** @type {keyof typeof tabOf} */ what, /** @type {'tag' | 'user'} */ filter, /** @type {string} */ id, /** @type {string} */ from) {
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
			<h1 class="min-w-0 flex-1 px-2 py-1 text-2xl font-semibold text-dark">Search</h1>
			<form method="post" action="/logout" class="shrink-0">
				<button class="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-medium text-on-accent hover:bg-accent/90"><Key width={18} height={18} class="shrink-0 text-inherit!" aria-hidden="true" />Sign out</button>
			</form>
		</div>

		<div role="tablist" aria-label="Search sections" class="mb-5 flex flex-wrap gap-1 border-b border-taupe3">
			{#each tabs as t (t)}
				<button
					role="tab"
					id="tab-{t}"
					aria-selected={tab === t}
					aria-controls="panel-{t}"
					onclick={() => choose(t)}
					class="-mb-px rounded-t-md border-b-2 px-4 py-2 text-sm font-medium {tab === t ? 'border-dark text-dark' : 'border-transparent text-grey3 hover:bg-taupe2'}"
				>
					{t}{#if t === 'Requests' && data.requests.length}<span class="ml-1 rounded-full bg-accent px-1.5 text-xs text-on-accent">{data.requests.length}</span>{/if}
				</button>
			{/each}
		</div>

		<div role="tabpanel" id="panel-{tab}" aria-labelledby="tab-{tab}">
			{#if tab === 'Users'}
				<SearchUsers users={data.users} bind:view={views.users} onshow={(what, id) => show(what, 'user', id, 'Users')} />
			{:else if tab === 'Texts'}
				<AdminTexts texts={originals} bind:view={views.texts} {tagsOf} {tagName} {userName} credits={data.tagCredits} onselect={(t) => textModal?.open(t.id)} onback={choose} />
			{:else if tab === 'Commentaries'}
				<AdminTexts glosses texts={commentaries} bind:view={views.commentaries} {tagsOf} {tagName} {userName} credits={data.tagCredits} onselect={(t) => textModal?.open(t.id)} onback={choose} />
			{:else if tab === 'Personae'}
				<AdminPersonae personae={data.personae} bind:view={views.personae} {tagsOf} {tagName} credits={data.tagCredits} onback={choose} />
			{:else if tab === 'Tags'}
				<TagsPane everyone="public" tags={data.usedTags} credits={data.tagCredits} bind:view={tagView} onshow={(what, id) => show(what, 'tag', id, 'Tags')} />
			{:else if tab === 'Requests'}
				<AdminRequests requests={data.requests} renunciations={data.renunciations} bind:requestView={views.requests} bind:renunciationView={views.renunciations} />
			{:else}
				<AdminCirculation groups={data.groups} bind:groupView={views.groups} />
			{/if}
		</div>
	</div>
</main>

<AdminTextModal bind:this={textModal} texts={data.texts} />
