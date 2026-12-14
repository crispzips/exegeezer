<script>
	import { LIMITS } from '#lib/limits.js';
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { afterNavigate, goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import TextsBrowser from '#lib/components/TextsBrowser.svelte';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import AboutMe from '#lib/components/AboutMe.svelte';
	import SettingsPane from '#lib/components/SettingsPane.svelte';
	import TagField from '#lib/components/TagField.svelte';
	import TagBubbles from '#lib/components/TagBubbles.svelte';
	import TagCredits from '#lib/components/TagCredits.svelte';
	import TagsPane from '#lib/components/TagsPane.svelte';
	import { freshTagView } from '#lib/tagList.js';
	import { freshView, listed } from '#lib/listView.js';
	import SortHeading from '#lib/components/admin/SortHeading.svelte';
	import RequestsPane from '#lib/components/RequestsPane.svelte';
	import CirculationPane from '#lib/components/CirculationPane.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import TabMenu from '#lib/components/TabMenu.svelte';
	import AttributeSetsPane from '#lib/components/AttributeSetsPane.svelte';
	import CharacterAttributes from '#lib/components/CharacterAttributes.svelte';
	import { caretAtEnd } from '#lib/utilities/caretAtEnd.js';
	import { choosableStatuses, isSealed, LOCKED_MESSAGE, SEALED_MESSAGE, SEALED_TIME_MESSAGE, sealWarning, UNSEAL_MESSAGE, VISIBILITIES } from '#lib/textStatus.js';
	import DistillateChoice from '#lib/components/DistillateChoice.svelte';
	import { fromLocalInput, toLocalInput } from '#lib/utilities/localTime.js';
	import { Scroll, MessageCircleReply, ListUl, Grid, Plus, Feather, ChessPawn, Edit, Trash, Key } from '@boxicons/svelte';

	let { data, form } = $props();
	let busy = $state(false);
	let editing = $state(false);
	let draft = $state('');
	/** why the name could not be saved ('' = no trouble) */
	let nameError = $state('');
	let formEl;
	/** @type {HTMLDialogElement | undefined} */
	let personaDialog;
	/** @type {HTMLDialogElement | undefined} */
	let characterDialog;
	/** @type {HTMLDialogElement | undefined} */
	let characterDetailDialog;
	let openCharacterId = $state('');
	const openCharacter = $derived(data.characters.find((c) => c.id === openCharacterId));
	/** values being edited in the character modal; each field saves when you leave it */
	let cdraft = $state({ name: '', story: '' });
	/** the field open for editing ('' = none: the modal reads like a display) */
	let cfield = $state('');
	/** @type {HTMLFormElement | undefined} */
	let characterFormEl;
	function resetCharacterDraft() {
		if (openCharacter) cdraft = { name: openCharacter.name, story: openCharacter.story ?? '' };
	}
	function openCharacterDetail(/** @type {string} */ id) {
		openCharacterId = id;
		resetCharacterDraft();
		cfield = '';
		characterDetailDialog?.showModal();
	}
	function cancelCharacterField() {
		cfield = '';
		resetCharacterDraft();
	}
	/** leave a field: save if anything changed, otherwise just close it */
	async function commitCharacterField() {
		if (!cfield) return; // already left (Enter, then the blur from the field going away)
		cfield = '';
		if (!openCharacter) return;
		if (cdraft.name.trim() === openCharacter.name && cdraft.story.trim() === (openCharacter.story ?? '')) return;
		await tick();
		characterFormEl?.requestSubmit();
	}
	/** @type {HTMLDialogElement | undefined} */
	let detailDialog;
	/** @type {HTMLDialogElement | undefined} */
	let textDialog;
	/** id of the text whose properties the text modal edits */
	let editTextId = $state('');
	const editText = $derived(data.texts.find((x) => x.id === editTextId));
	/** @type {{ title: string, message: string, confirm: string, run: () => void } | null} */
	let deleteRequest = $state(null);
	/** @type {HTMLFormElement | undefined} */
	let deleteFormEl;
	let deleteId = $state('');
	/** values being edited in the text modal; each field saves when you leave it */
	let tdraft = $state({ title: '', personaId: '', productionStatus: '', visibility: '', publishAt: '' });
	/** the field currently open for editing ('' = none: the modal reads like a display) */
	let tfield = $state('');
	/** @type {HTMLFormElement | undefined} */
	let textFormEl;
	function resetDraft() {
		const t = data.texts.find((x) => x.id === editTextId);
		if (t) tdraft = { title: t.title, personaId: t.personaId ?? '', productionStatus: t.productionStatus, visibility: t.visibility, publishAt: toLocalInput(t.publishAt) };
	}
	/** publishing asks first what becomes of the text's distillates (DistillateChoice); the answer goes with the form */
	let askDistillates = $state(false);
	let tdistillates = $state('');
	/** said once a text is published with its distillates to be chosen later */
	let tnote = $state('');
	function openTextEditor(id) {
		editTextId = id;
		resetDraft();
		tfield = '';
		askDistillates = false;
		tdistillates = '';
		tnote = '';
		textDialog?.showModal();
	}
	/** leave a field: save if its value changed, otherwise just close it */
	async function commitField() {
		if (!tfield) return; // already left (e.g. Enter, then the blur from the field going away)
		const left = tfield;
		tfield = '';
		const t = data.texts.find((x) => x.id === editTextId);
		if (!t) return;
		// a text is sealed once it has its time: choosing the status asks for that next (a sealed text's time never changes)
		const sealing = tdraft.productionStatus === 'sealed' && t.type !== 'commentary' && t.productionStatus !== 'sealed';
		if (sealing && !fromLocalInput(tdraft.publishAt)) {
			if (left === 'publishAt') return resetDraft();
			return void (tfield = 'publishAt');
		}
		const same = !sealing && tdraft.title.trim() === t.title && tdraft.personaId === (t.personaId ?? '') && tdraft.productionStatus === t.productionStatus && tdraft.visibility === t.visibility;
		if (same) return;
		if (sealing && !confirm(sealWarning(fmt(fromLocalInput(tdraft.publishAt))))) return resetDraft();
		if (tdraft.productionStatus === 'published' && tdraft.visibility === 'public' && t.productionStatus !== 'published') return void (askDistillates = true);
		await submitText();
	}
	async function submitText() {
		await tick(); // the form posts its hidden fields, which must have caught up with the draft first
		textFormEl?.requestSubmit();
	}
	/** @param {string} choice */
	async function publishWith(choice) {
		askDistillates = false;
		tdistillates = choice;
		await submitText();
	}
	/** a value just clicked becomes its dropdown, focused and already dropped @param {HTMLSelectElement} node */
	function dropped(node) {
		node.focus();
		try {
			node.showPicker();
		} catch {
			// a browser that can't be told to open it: it is focused, and a click or a key opens it
		}
	}
	function cancelField() {
		tfield = '';
		resetDraft();
	}
	/** @type {HTMLFormElement | undefined} */
	let personaDeleteFormEl;
	let personaDeleteId = $state('');
	function askDeletePersona(pa) {
		deleteRequest = {
			title: 'Delete this persona?',
			message: `This deletes the persona "${pa.name}". Your texts written as it go back to "self".`,
			confirm: 'Delete',
			run: () => {
				personaDeleteId = pa.id;
				queueMicrotask(() => personaDeleteFormEl?.requestSubmit());
			}
		};
	}
	function askDelete(t) {
		deleteRequest = {
			title: t.type === 'commentary' ? 'Delete this commentary?' : 'Delete this text?',
			message: `This destroys everything of "${t.title}": its words, its details and every commentary on it. This cannot be undone. Where it has other authors, it happens once they all agree.`,
			confirm: 'Delete',
			run: () => {
				deleteId = t.id;
				queueMicrotask(() => deleteFormEl?.requestSubmit());
			}
		};
	}
	/** id of the persona whose properties the detail modal shows */
	let detailId = $state('');
	const detail = $derived(data.personae.find((x) => x.id === detailId));
	/** values being edited in the persona modal; each field saves when you leave it */
	let pdraft = $state({ name: '', image: '', description: '', pseudonymous: false });
	/** the field open for editing ('' = none: the modal reads like a display) */
	let pfield = $state('');
	/** @type {HTMLFormElement | undefined} */
	let personaFormEl;
	function resetPersonaDraft() {
		const d = data.personae.find((x) => x.id === detailId);
		if (d) pdraft = { name: d.name, image: d.image ?? '', description: d.description ?? '', pseudonymous: d.pseudonymous };
	}
	function openDetail(id) {
		detailId = id;
		resetPersonaDraft();
		pfield = '';
		detailDialog?.showModal();
	}
	/** leave a field: save if anything changed, otherwise just close it */
	async function commitPersonaField() {
		if (!pfield) return; // already left (e.g. Enter, then the blur from the field going away)
		pfield = '';
		const d = data.personae.find((x) => x.id === detailId);
		if (!d) return;
		const same = pdraft.name.trim() === d.name && pdraft.image.trim() === (d.image ?? '') && pdraft.description.trim() === (d.description ?? '');
		if (same) return;
		await tick(); // as in commitField
		personaFormEl?.requestSubmit();
	}
	/** the pseudonymous box saves as soon as it is changed */
	async function savePseudonymous() {
		await tick(); // as in commitField
		personaFormEl?.requestSubmit();
	}
	function cancelPersonaField() {
		pfield = '';
		resetPersonaDraft();
	}
	const defaultPersonaName = $derived(data.authorChoices.find((pa) => pa.id === data.defaultPersonaId)?.name ?? '');
	const tabs = ['Profile', 'Texts', 'Commentaries', 'Personae', 'Characters', 'Tags', 'Requests', 'Circulation', 'Settings'];
	const awaiting = $derived(data.requests.filter((r) => r.awaitingMe).length + data.correspondence.filter((c) => c.state === 'received').length);
	// `?tab=settings` (where /settings leads) opens that tab; clicking another just switches
	const tabFor = (/** @type {URL} */ url) => tabs.find((t) => t.toLowerCase() === url.searchParams.get('tab')) ?? 'Profile';
	let tab = $state(tabFor(page.url));
	/** how the Tags tab's list is searched, filtered and sorted */
	let tagView = $state(freshTagView());
	/** how the Texts, Commentaries and Personae tabs' lists are sorted */
	let textsSort = $state(freshView());
	let commentariesSort = $state(freshView());
	let personaeSort = $state(freshView());
	/** what the texts' and commentaries' lists are sorted by (the title; the rest as the admin's tables) */
	const textSorts = {
		title: { by: (/** @type {any} */ t) => t.title },
		commented: { by: (/** @type {any} */ t) => Number(!!t.commented), down: true },
		tags: { by: (/** @type {any} */ t) => (t.tags ?? []).map((/** @type {any} */ x) => x.name).join(', ') },
		author: { by: (/** @type {any} */ t) => t.author ?? '' },
		status: { by: (/** @type {any} */ t) => t.productionStatus },
		visibility: { by: (/** @type {any} */ t) => t.visibility },
		created: { by: (/** @type {any} */ t) => t.createdAt, down: true }
	};
	/** @type {import('#lib/listView.js').ListSpec<any>} */
	const textSpec = { search: () => [], filters: [], initial: { sort: 'created', down: true }, sorts: textSorts };
	/** @type {import('#lib/listView.js').ListSpec<any>} */
	const personaSpec = {
		search: () => [],
		filters: [],
		initial: { sort: 'created', down: false },
		sorts: { name: { by: (/** @type {any} */ pa) => pa.name }, created: { by: (/** @type {any} */ pa) => pa.createdAt, down: true } }
	};
	/** id of the tag that the Texts, Commentaries and Personae tabs are narrowed to ('' = none) */
	let taggedId = $state('');
	/** id of the text that the Commentaries tab is narrowed to the user's commentaries on ('' = none): `&on=<id>` */
	const onFor = (/** @type {URL} */ url) => url.searchParams.get('on') ?? '';
	let onId = $state(onFor(page.url));
	// following a link here picks the tab afresh; a form's own navigation (it drops the query) leaves it be
	afterNavigate(({ type, to }) => {
		if (type !== 'form' && to) {
			tab = tabFor(to.url);
			taggedId = '';
			onId = onFor(to.url);
			// a new account arrives with the cursor at the end of its name. The mark then leaves the address, so
			// that reloading the page doesn't do it again
			if (to.url.searchParams.has('welcome')) {
				startEdit();
				goto(to.url.pathname, { shallow: true, replace: true });
			}
		}
	});
	/** 'list' | 'icons' */
	let view = $state(/** @type {'list' | 'icons'} */ ('list'));
	const day = (iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
	const typeLabel = { original: 'Original text', commentary: 'Commentary' };
	const fmt = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
	const p = $derived(data.profile);
	// commentaries are texts too, but are listed in their own tab only
	const originals = $derived(data.texts.filter((t) => t.type !== 'commentary'));
	const commentaries = $derived(data.texts.filter((t) => t.type === 'commentary'));
	/** the tag narrowed to (a number on the Tags tab was clicked): the lists show only what the user has put it on */
	const tagged = $derived(data.usedTags.find((t) => t.id === taggedId));
	const taggedTexts = $derived(new Set([...(tagged?.textIds ?? []), ...(tagged?.commentaryIds ?? [])]));
	const narrowed = (/** @type {typeof data.texts} */ list) => (tagged ? list.filter((t) => taggedTexts.has(t.id)) : list);
	const shownOriginals = $derived(listed([...narrowed(originals)], textSpec, textsSort));
	// (those the user only edits are someone else's)
	const shownCommentaries = $derived(listed(narrowed(commentaries).filter((t) => !onId || (t.commentaryOn === onId && !t.editorOnly)), textSpec, commentariesSort));
	const shownPersonae = $derived(listed(tagged ? data.personae.filter((pa) => tagged.personaIds.includes(pa.id)) : [...data.personae], personaSpec, personaeSort));
	const shownCharacters = $derived(tagged ? data.characters.filter((c) => tagged.characterIds.includes(c.id)) : data.characters);
	const tabOf = /** @type {const} */ ({ texts: 'Texts', commentaries: 'Commentaries', personae: 'Personae', characters: 'Characters' });
	function showTagged(/** @type {keyof typeof tabOf} */ what, /** @type {string} */ id) {
		taggedId = id;
		onId = '';
		tab = tabOf[what];
	}

	function startEdit() {
		draft = p.name;
		editing = true;
	}
	function cancel() {
		draft = p.name; // so the blur from removing the input doesn't save
		nameError = '';
		editing = false;
	}
</script>

<svelte:head><title>Profile · Exegeezer</title></svelte:head>

<main class="mx-auto w-full max-w-5xl px-6 py-10">
	<div class="rounded-2xl border border-taupe3 bg-taupe1 p-8 shadow-md">
		<div class="mb-6 flex items-start gap-3">
		<form
			bind:this={formEl}
			method="post"
			action="?/updateProfile"
			use:enhance={() => {
				busy = true;
				return async ({ result, update }) => {
					nameError = result.type === 'failure' ? String(result.data?.message ?? 'Could not save.') : '';
					// a save is not applied as a form result, which would pull the cursor out of whatever is being typed in next
					if (result.type === 'success') {
						await invalidateAll();
						editing = false;
					} else await update({ reset: false });
					busy = false;
				};
			}}
			class="min-w-0 flex-1"
		>
			{#if editing}
				<input
					name="name"
					aria-label="Name"
					autocomplete="name"
					maxlength={LIMITS.name}
					use:caretAtEnd
					bind:value={draft}
					onkeydown={(e) => {
						if (e.key === 'Enter') { e.preventDefault(); formEl.requestSubmit(); }
						else if (e.key === 'Escape') cancel();
					}}
					onblur={() => (draft.trim() === p.name ? cancel() : formEl.requestSubmit())}
					class="w-full rounded-md px-2 py-1 text-2xl font-semibold"
				/>
			{:else}
				<h1 class="text-2xl font-semibold text-dark">
					<button
						type="button"
						onclick={startEdit}
						title="Click to edit"
						class="w-full cursor-text rounded-md px-2 py-1 text-left hover:bg-taupe2"
					>
						{#if p.name}{p.name}{:else}<span class="font-normal text-grey3">No name</span>{/if}
					</button>
				</h1>
			{/if}
			<p class="mt-1 px-2 text-xs text-grey3">Name</p>
			{#if nameError}<p role="alert" class="mt-2 text-sm text-red">{nameError}</p>{/if}
		</form>
		<form method="post" action="/logout" class="shrink-0">
			<button class="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-medium text-on-accent hover:bg-accent/90"><Key width={18} height={18} class="shrink-0 text-inherit!" aria-hidden="true" />Sign out</button>
		</form>
		</div>

		<TabMenu label="Profile sections" {tabs} {tab} counts={{ Requests: awaiting }} onchoose={(t) => { tab = t; taggedId = ''; onId = ''; }} />

		{#if form?.notice}<p role="status" class="mb-3 rounded-md border border-taupe3 px-3 py-2 text-sm text-dark">{form.notice}</p>{/if}
		{#if tab !== 'Personae' && form?.textMessage && !form?.textEditId}<p role="alert" class="mb-3 text-sm text-red">{form.textMessage}</p>{/if}

		{#if tab === 'Profile'}
			<div role="tabpanel" id="panel-Profile" aria-labelledby="tab-Profile">
				<AboutMe about={data.about} />
				<hr class="my-6 border-taupe3" />
				<div class="flex flex-col gap-1 text-sm">
					<span class="font-medium text-dark">Email</span>
					<span class="text-grey3">{p.email}</span>
					<span class="mt-2 font-medium text-dark">Email confirmed</span>
					<span class="text-grey3">{p.emailVerified ? 'Yes' : 'No'}</span>
				</div>
				<hr class="my-6 border-taupe3" />
				<dl class="grid grid-cols-2 gap-y-2 text-sm">
					<dt class="text-grey3">Member since</dt><dd class="text-right text-dark">{fmt(p.createdAt)}</dd>
					<dt class="text-grey3">Last updated</dt><dd class="text-right text-dark">{fmt(p.updatedAt)}</dd>
					<dt class="text-grey3">Texts</dt><dd class="text-right text-dark">{data.textCount}</dd>
					<dt class="text-grey3">Account ID</dt><dd class="truncate text-right font-mono text-xs text-dark">{p.id}</dd>
				</dl>
			</div>
		{:else if tab === 'Texts'}
			<div role="tabpanel" id="panel-Texts" aria-labelledby="tab-Texts">
				<div class="mb-3 flex items-center justify-between gap-1">
					<a href="/exejeeze?new" aria-label="Create new text" class="group relative rounded-md border border-taupe3 bg-taupe2 p-1 hover:bg-taupe3">
						<Plus width={18} height={18} />
						<span role="tooltip" class="pointer-events-none absolute top-1/2 left-full z-10 ml-2 -translate-y-1/2 rounded-md border border-taupe3 bg-taupe1 px-2 py-1 text-xs whitespace-nowrap text-grey3 opacity-0 shadow-md group-hover:opacity-100 group-focus-visible:opacity-100">Create new text</span>
					</a>
					{#if originals.length}
						{@render viewToggle()}
					{/if}
				</div>
				{@render tagFilter()}
				{#if shownOriginals.length}
					<TextsBrowser texts={shownOriginals} {view} onselect={(t) => (t.editorOnly ? goto(`/exejeeze?text=${t.id}`) : openTextEditor(t.id))} oniconselect={(t) => goto(`/exejeeze?text=${t.id}`)}>
						{#snippet heading(/** @type {string} */ column, /** @type {string} */ label, /** @type {any} */ extras)}<SortHeading {column} {label} {...extras} spec={textSpec} bind:view={textsSort} />{/snippet}
						{#snippet actions(t)}{@render textActions(t)}{/snippet}
					</TextsBrowser>
					{#if view === 'list'}{@render tagCredits(shownOriginals)}{/if}
				{:else}
					<p class="text-sm text-grey3">{tagged ? 'None of your texts has this tag.' : 'You have no texts yet.'}</p>
				{/if}
			</div>
		{:else if tab === 'Commentaries'}
			<div role="tabpanel" id="panel-Commentaries" aria-labelledby="tab-Commentaries">
				{@render tagFilter()}
				{#if onId}
					<div class="my-3 flex text-sm">
						<span class="flex min-w-0 items-center gap-1 rounded-full bg-taupe2 py-0.5 pr-1 pl-3">
							<span class="min-w-0 break-words">On “{shownCommentaries[0]?.referent?.title ?? 'one text'}”</span>
							<button type="button" onclick={() => (onId = '')} data-symbolism-keep aria-label="Stop filtering by this text" use:tip={'Show all'} data-tip-place="below" class="flex size-5 shrink-0 items-center justify-center rounded-full hover:bg-taupe3">×</button>
						</span>
					</div>
				{/if}
				{#if shownCommentaries.length}
					<div class="mb-3 flex justify-end">
						{@render viewToggle()}
					</div>
					<TextsBrowser texts={shownCommentaries} glosses {view} onselect={(t) => (t.editorOnly ? goto(`/exejeeze?text=${t.id}`) : openTextEditor(t.id))} oniconselect={(t) => goto(`/exejeeze?text=${t.id}`)}>
						{#snippet heading(/** @type {string} */ column, /** @type {string} */ label, /** @type {any} */ extras)}<SortHeading {column} {label} {...extras} spec={textSpec} bind:view={commentariesSort} />{/snippet}
						{#snippet actions(t)}{@render textActions(t)}{/snippet}
					</TextsBrowser>
					{#if view === 'list'}{@render tagCredits(shownCommentaries)}{/if}
				{:else}
					<p class="text-sm text-grey3">{onId ? 'You have no commentaries on this text.' : tagged ? 'None of your commentaries has this tag.' : 'You have no commentaries yet. One begins when you first comment on a text.'}</p>
				{/if}
			</div>
		{:else if tab === 'Characters'}
			<div role="tabpanel" id="panel-Characters" aria-labelledby="tab-Characters" class="grid gap-6 md:grid-cols-[3fr_2fr]">
				<div class="min-w-0">
				<div class="flex items-center justify-between">
					<h2 class="px-1 text-sm font-semibold text-dark">Characters</h2>
					<button type="button" onclick={() => characterDialog?.showModal()} aria-label="Add new character" use:tip={'Add new character'} class="rounded-md p-1 hover:bg-taupe2"><Plus width={18} height={18} /></button>
				</div>
				{@render tagFilter()}
				{#if shownCharacters.length}
					<ul class="mb-3 divide-y divide-taupe3 text-sm">
						{#each shownCharacters as c (c.id)}
							<li class="px-1 py-1">
								<button type="button" onclick={() => openCharacterDetail(c.id)} class="flex min-h-14 w-full items-center gap-3 rounded-md px-2 py-1 text-left hover:bg-taupe2">
								<ChessPawn width={18} height={18} class="shrink-0" aria-hidden="true" />
								<span class="min-w-0 flex-1">
									<span class="block truncate font-medium text-dark">{c.name}</span>
									{#if c.story}<span class="block truncate text-xs text-grey3">{c.story}</span>{/if}
									{#if c.texts.length}<span class="block truncate text-xs text-grey3">In {c.texts.map((t) => t.title).join(', ')}</span>{/if}
								</span>
								<span class="hidden w-[12%] shrink-0 truncate text-xs text-grey3 sm:block">{c.personae.map((pa) => pa.name).join(', ')}</span>
								<span class="w-1/4 shrink-0"><TagBubbles tags={c.tags} /></span>
								<span class="shrink-0 text-xs text-grey3">{day(c.createdAt)}</span>
								</button>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="my-3 text-sm text-grey3">{tagged ? 'None of your characters has this tag.' : 'You have no characters yet.'}</p>
				{/if}
				<dialog
					bind:this={characterDetailDialog}
					onclick={(e) => { if (e.target === characterDetailDialog) characterDetailDialog?.close(); }}
					onclose={() => (cfield = '')}
					class="m-auto w-[min(92vw,30rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
				>
					{#if openCharacter}
						<div class="flex flex-col gap-3 text-sm">
							<form
								bind:this={characterFormEl}
								method="post"
								action="?/updateCharacter"
								use:enhance={() => {
									busy = true;
									return async ({ result, update }) => {
										await update({ reset: false });
										await invalidateAll();
										if (result.type !== 'success') resetCharacterDraft();
										busy = false;
									};
								}}
								class="flex flex-col gap-3"
							>
								<input type="hidden" name="id" value={openCharacter.id} />
								<input type="hidden" name="name" value={cdraft.name} />
								<input type="hidden" name="story" value={cdraft.story} />
								<div class="flex items-center gap-2">
									<ChessPawn width={20} height={20} class="shrink-0" aria-hidden="true" />
									{#if cfield === 'name'}
										<!-- svelte-ignore a11y_autofocus -->
										<input
											autofocus
											bind:value={cdraft.name}
											maxlength={LIMITS.name}
											aria-label="Name"
											onkeydown={(e) => {
												if (e.key === 'Enter') { e.preventDefault(); commitCharacterField(); }
												else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelCharacterField(); }
											}}
											onblur={commitCharacterField}
											class="w-full rounded-md px-2 py-1 text-lg font-semibold"
										/>
									{:else}
										<h2 class="min-w-0 flex-1 text-lg font-semibold">
											<button type="button" onclick={() => (cfield = 'name')} use:tip={'Click to edit'} data-tip-place="below" class="w-full cursor-text truncate rounded-md px-2 py-1 text-left hover:bg-taupe2">{openCharacter.name}</button>
										</h2>
									{/if}
								</div>
								<div>
									<span class="px-2 text-grey3">Story</span>
									{#if cfield === 'story'}
										<!-- svelte-ignore a11y_autofocus -->
										<textarea
											autofocus
											rows="5"
											bind:value={cdraft.story}
											maxlength={LIMITS.characterStory}
											aria-label="Story"
											onkeydown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelCharacterField(); } }}
											onblur={commitCharacterField}
											class="mt-0.5 w-full rounded-md px-2 py-1"
										></textarea>
									{:else}
										<button type="button" onclick={() => (cfield = 'story')} use:tip={'Click to edit'} data-tip-place="below" class="mt-0.5 block w-full cursor-text rounded-md px-2 py-1 text-left whitespace-pre-line hover:bg-taupe2 {openCharacter.story ? 'text-dark' : 'text-grey3'}">{openCharacter.story || 'None'}</button>
									{/if}
								</div>
								{#if form?.characterEditMessage}<p role="alert" class="px-2 text-red">{form.characterEditMessage}</p>{/if}
							</form>
							<p class="px-2 text-xs text-grey3">Belongs to {openCharacter.personae.map((pa) => pa.name).join(', ') || 'your personae'} · created {day(openCharacter.createdAt)}</p>
							<div class="px-2">
								{#key openCharacter.id}<TagField kind="character" id={openCharacter.id} onchange={invalidateAll} />{/key}
							</div>
							<div>
								<span class="px-2 text-grey3">Appears in ({openCharacter.texts.length}) texts</span>
								{#if openCharacter.texts.length}
									<ul class="mt-1 divide-y divide-taupe3">
										{#each openCharacter.texts as t (t.id)}
											<li><a href="/exejeeze?text={t.id}" class="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-taupe2"><Scroll width={18} height={18} class="shrink-0" /><span class="min-w-0 flex-1 truncate">{t.title}</span></a></li>
										{/each}
									</ul>
								{:else}
									<p class="mt-1 px-2 text-xs text-grey3">None yet.</p>
								{/if}
							</div>
							{#key openCharacter.id}<CharacterAttributes character={openCharacter} sets={data.attributeSets} />{/key}
							<p class="px-2 text-xs text-grey3">Click a value to change it. Changes save when you leave the field; Esc cancels.</p>
							<div class="flex justify-end">
								<button type="button" onclick={() => characterDetailDialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
							</div>
						</div>
					{/if}
				</dialog>
				<dialog
					bind:this={characterDialog}
					onclick={(e) => { if (e.target === characterDialog) characterDialog?.close(); }}
					class="m-auto w-[min(92vw,28rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
				>
					<form
						method="post"
						action="?/createCharacter"
						use:enhance={() => {
							busy = true;
							return async ({ result, update }) => {
								await update({ reset: result.type === 'success' });
								await invalidateAll();
								if (result.type === 'success') characterDialog?.close();
								busy = false;
							};
						}}
						class="flex flex-col gap-2 text-sm"
					>
						<h2 class="text-base font-semibold text-dark">New character</h2>
						<input name="name" maxlength={LIMITS.name} placeholder="Name" value={form?.characterName ?? ''} class="rounded-md px-2 py-1" />
						<textarea name="story" maxlength={LIMITS.characterStory} rows="4" placeholder="Story (optional): the character's own biography" class="rounded-md px-2 py-1">{form?.characterStory ?? ''}</textarea>
						<p class="text-xs text-grey3">It is given to your default persona{#if defaultPersonaName}, {defaultPersonaName}{/if}.</p>
						{#if form?.characterMessage}<p role="alert" class="text-red">{form.characterMessage}</p>{/if}
						<div class="mt-2 flex justify-end gap-2">
							<button type="button" onclick={() => characterDialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Cancel</button>
							<button disabled={busy} class="rounded-md border border-taupe3 bg-taupe2 px-3 py-1.5 font-medium text-dark hover:bg-taupe3 disabled:opacity-50">Create character</button>
						</div>
					</form>
				</dialog>
			</div>
				<div class="min-w-0">
					<AttributeSetsPane sets={data.attributeSets} message={form?.attributeMessage ?? ''} />
				</div>
			</div>
		{:else if tab === 'Tags'}
			<div role="tabpanel" id="panel-Tags" aria-labelledby="tab-Tags">
				<TagsPane characters tags={data.usedTags} credits={data.tagCredits} bind:view={tagView} onshow={showTagged} onrename={invalidateAll} />
			</div>
		{:else if tab === 'Requests'}
			<div role="tabpanel" id="panel-Requests" aria-labelledby="tab-Requests">
				<RequestsPane requests={data.requests} correspondence={data.correspondence} renunciations={data.renunciations} />
			</div>
		{:else if tab === 'Circulation'}
			<div role="tabpanel" id="panel-Circulation" aria-labelledby="tab-Circulation">
				<CirculationPane circulated={data.circulated} groups={data.groups} />
			</div>
		{:else if tab === 'Settings'}
			<div role="tabpanel" id="panel-Settings" aria-labelledby="tab-Settings">
				<SettingsPane hasPassword={data.hasPassword} personae={data.authorChoices} defaultPersonaId={data.defaultPersonaId} defaultMessage={form?.defaultMessage} message={form?.passwordMessage} saved={form?.passwordSaved} />
			</div>
		{:else}
			<div role="tabpanel" id="panel-Personae" aria-labelledby="tab-Personae">
				<div class="flex justify-end">
					{@render addButton()}
				</div>
				{@render tagFilter()}
				{#if shownPersonae.length}
					<div class="mt-3 flex items-center justify-between border-b border-taupe3 px-3 pb-1 text-xs text-grey3">
						<SortHeading column="name" label="Name" spec={personaSpec} bind:view={personaeSort} />
						<SortHeading column="created" label="Created" spec={personaSpec} bind:view={personaeSort} />
					</div>
					<ul class="mb-3 divide-y divide-taupe3 text-sm">
						{#each shownPersonae as pa (pa.id)}
							<li class="group flex items-center gap-1 px-1 py-1">
								<button type="button" onclick={() => openDetail(pa.id)} class="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-1 text-left hover:bg-taupe2">
									<Feather width={18} height={18} class="shrink-0" />
									<span class="min-w-0 flex-1">
										<span class="block truncate font-medium text-dark">{pa.name}</span>
										{#if pa.description}<span class="block truncate text-xs text-grey3">{pa.description}</span>{/if}
									</span>
									<span class="w-2/5 shrink-0"><TagBubbles tags={pa.tags} /></span>
									<span class="shrink-0 text-xs text-grey3">{day(pa.createdAt)}</span>
								</button>
								<div class="flex min-w-[2rem] shrink-0 items-center justify-end py-1">
									{#if pa.isSelf}
										<span class="text-xs text-grey3" title="Your default persona; it can't be deleted">default</span>
									{:else if pa.locked}
										<span class="text-xs text-grey3" title="Author of a published, public text, so it can't be deleted">in use</span>
									{:else}
										<!-- appears on hover, or when focused with the keyboard -->
										<button type="button" onclick={() => askDeletePersona(pa)} aria-label="Delete persona {pa.name}" title="Delete" class="rounded-md p-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-taupe3"><Trash width={18} height={18} /></button>
									{/if}
								</div>
							</li>
						{/each}
					</ul>
					{@render tagCredits(shownPersonae)}
				{:else}
					<p class="my-3 text-sm text-grey3">{tagged ? 'None of your personae has this tag.' : 'You have no personae yet.'}</p>
				{/if}
				<div class="flex justify-end">
					{@render addButton()}
				</div>
				<dialog
					bind:this={detailDialog}
					onclick={(e) => { if (e.target === detailDialog) detailDialog?.close(); }}
					onclose={() => (pfield = '')}
					class="m-auto w-[min(92vw,30rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
				>
					{#if detail}
						<form
							bind:this={personaFormEl}
							method="post"
							action="?/updatePersona"
							use:enhance={() => {
								busy = true;
								return async ({ result, update }) => {
									await update({ reset: false });
									await invalidateAll();
									if (result.type !== 'success') resetPersonaDraft();
									busy = false;
								};
							}}
							class="flex flex-col gap-3 text-sm"
						>
							<input type="hidden" name="id" value={detail.id} />
							<input type="hidden" name="name" value={pdraft.name} />
							<input type="hidden" name="image" value={pdraft.image} />
							<input type="hidden" name="description" value={pdraft.description} />
							<input type="hidden" name="pseudonymous" value={pdraft.pseudonymous ? '1' : '0'} />

							<div class="flex items-center gap-4">
								{#if detail.image}
									<img src={detail.image} alt="" class="size-20 shrink-0 rounded-bubble border-4 border-taupe3 object-cover" />
								{:else}
									<span class="flex size-20 shrink-0 items-center justify-center rounded-bubble border-4 border-taupe3 bg-taupe2"><Feather size="lg" /></span>
								{/if}
								<div class="min-w-0 flex-1">
									<!-- the name: reads as a heading, becomes an input on click (not for "self") -->
									{#if pfield === 'name'}
										<!-- svelte-ignore a11y_autofocus -->
										<input
											autofocus
											bind:value={pdraft.name}
											maxlength={LIMITS.name}
											aria-label="Name"
											onkeydown={(e) => {
												if (e.key === 'Enter') { e.preventDefault(); commitPersonaField(); }
												else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelPersonaField(); }
											}}
											onblur={commitPersonaField}
											class="w-full rounded-md px-2 py-1 text-lg font-semibold"
										/>
									{:else if detail.isSelf}
										<h2 class="truncate px-2 py-1 text-lg font-semibold" title="Your default persona's name can't be changed">{detail.name}</h2>
									{:else}
										<h2 class="text-lg font-semibold">
											<button type="button" onclick={() => (pfield = 'name')} title="Click to edit" class="w-full cursor-text truncate rounded-md px-2 py-1 text-left hover:bg-taupe2">{detail.name}</button>
										</h2>
									{/if}
									<p class="px-2 text-xs text-grey3">Created {day(detail.createdAt)}{detail.isSelf ? ' · your default persona' : ''}</p>
								</div>
							</div>
							{#if form?.editId === detail.id && form?.personaMessage}<p role="alert" class="px-2 text-red">{form.personaMessage}</p>{/if}

							<div>
								<span class="px-2 text-grey3">Image address</span>
								{#if pfield === 'image'}
									<!-- svelte-ignore a11y_autofocus -->
									<input
										autofocus
										type="url"
										placeholder="https://…"
										bind:value={pdraft.image}
										maxlength={LIMITS.address}
										aria-label="Image address"
										onkeydown={(e) => {
											if (e.key === 'Enter') { e.preventDefault(); commitPersonaField(); }
											else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelPersonaField(); }
										}}
										onblur={commitPersonaField}
										class="mt-0.5 w-full rounded-md px-2 py-1"
									/>
								{:else}
									<button type="button" onclick={() => (pfield = 'image')} title="Click to edit" class="mt-0.5 block w-full cursor-text truncate rounded-md px-2 py-1 text-left hover:bg-taupe2 {detail.image ? 'text-dark' : 'text-grey3'}">{detail.image || 'None'}</button>
								{/if}
							</div>

							<div>
								<span class="px-2 text-grey3">Description</span>
								{#if pfield === 'description'}
									<!-- svelte-ignore a11y_autofocus -->
									<textarea
										autofocus
										rows="3"
										bind:value={pdraft.description}
										maxlength={LIMITS.personaDescription}
										aria-label="Description"
										onkeydown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelPersonaField(); } }}
										onblur={commitPersonaField}
										class="mt-0.5 w-full rounded-md px-2 py-1"
									></textarea>
								{:else}
									<button type="button" onclick={() => (pfield = 'description')} title="Click to edit" class="mt-0.5 block w-full cursor-text rounded-md px-2 py-1 text-left whitespace-pre-line hover:bg-taupe2 {detail.description ? 'text-dark' : 'text-grey3'}">{detail.description || 'None'}</button>
								{/if}
							</div>

							<div class="px-2">
								{#if detail.isSelf}
									<span class="text-grey3">Pseudonymous</span>
									<p class="mt-0.5 text-xs text-grey3">No: your "self" persona is you.</p>
								{:else}
									<label class="flex items-center gap-2">
										<input type="checkbox" bind:checked={pdraft.pseudonymous} onchange={savePseudonymous} />
										Pseudonymous
									</label>
									<p class="mt-1 text-xs text-grey3">{pdraft.pseudonymous ? "Others aren't shown that this persona is yours." : "This persona's page shows that it is yours, and your page lists it."}</p>
								{/if}
							</div>

							<div class="px-2">
								<TagField kind="persona" id={detail.id} onchange={invalidateAll} />
							</div>

							<div>
								<span class="px-2 text-grey3">Texts authored ({detail.texts.length})</span>
								{#if detail.texts.length}
									<ul class="mt-1 divide-y divide-taupe3">
										{#each detail.texts as t (t.id)}
											{@const Icon = t.type === 'commentary' ? MessageCircleReply : Scroll}
											<li>
												<a href="/exejeeze?text={t.id}" class="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-taupe2">
													<Icon width={18} height={18} class="shrink-0" />
													<span class="min-w-0 flex-1 truncate">{t.title}</span>
													<span class="shrink-0 text-xs text-grey3">{t.productionStatus} · {t.visibility}</span>
												</a>
											</li>
										{/each}
									</ul>
								{:else}
									<p class="mt-1 px-2 text-xs text-grey3">None yet.</p>
								{/if}
							</div>
							<p class="px-2 text-xs text-grey3">Click a value to change it. Changes save when you leave the field; Esc cancels.</p>
							<div class="flex justify-end">
								<button type="button" onclick={() => detailDialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
							</div>
						</form>
					{/if}
				</dialog>
				<dialog
					bind:this={personaDialog}
					onclick={(e) => { if (e.target === personaDialog) personaDialog?.close(); }}
					class="m-auto w-[min(92vw,28rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
				>
				<form
					method="post"
					action="?/createPersona"
					use:enhance={() => {
						busy = true;
						return async ({ result, update }) => {
							await update({ reset: result.type === 'success' });
							await invalidateAll();
							if (result.type === 'success') personaDialog?.close();
							busy = false;
						};
					}}
					class="flex flex-col gap-2 text-sm"
				>
					<h2 class="text-base font-semibold text-dark">New persona</h2>
					<input name="name" maxlength={LIMITS.name} placeholder="Name" value={form?.personaName ?? ''} class="rounded-md px-2 py-1" />
					<textarea name="description" maxlength={LIMITS.personaDescription} rows="2" placeholder="Description (optional)" class="rounded-md px-2 py-1">{form?.personaDescription ?? ''}</textarea>
					<label class="flex items-center gap-2">
						<input type="checkbox" name="pseudonymous" value="1" checked />
						Pseudonymous
					</label>
					<p class="text-xs text-grey3">Others aren't shown that a pseudonymous persona is yours.</p>
					{#if form?.personaMessage}<p role="alert" class="text-red">{form.personaMessage}</p>{/if}
					<div class="mt-2 flex justify-end gap-2">
						<button type="button" onclick={() => personaDialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Cancel</button>
						<button disabled={busy} class="rounded-md border border-taupe3 bg-taupe2 px-3 py-1.5 font-medium text-dark hover:bg-taupe3 disabled:opacity-50">Create persona</button>
					</div>
				</form>
				</dialog>
			</div>
		{/if}
	</div>
</main>

<ConfirmDialog bind:request={deleteRequest} />
<form
	bind:this={personaDeleteFormEl}
	method="post"
	action="?/deletePersona"
	hidden
	use:enhance={() => async ({ update }) => { await update(); await invalidateAll(); }}
>
	<input type="hidden" name="id" value={personaDeleteId} />
</form>
<form
	bind:this={deleteFormEl}
	method="post"
	action="?/deleteText"
	hidden
	use:enhance={() => async ({ update }) => { await update(); await invalidateAll(); }}
>
	<input type="hidden" name="id" value={deleteId} />
</form>

<dialog
	bind:this={textDialog}
	onclick={(e) => { if (e.target === textDialog) textDialog?.close(); }}
	onclose={() => (tfield = '')}
	class="m-auto w-[min(92vw,28rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
>
	{#if editText}
		{@const authorOptions = [...data.authorChoices, ...(editText.coAuthors ?? [])]}
		{@const authorName = authorOptions.find((c) => c.id === (editText.personaId ?? ''))?.name ?? '—'}
		{@const follows = editText.type === 'commentary' ? "A commentary follows the text it is on" : ''}
		{@const statuses = [...new Set([editText.productionStatus, ...(isSealed(editText) ? [] : choosableStatuses(!!editText.circulatedAt)).filter((v) => editText.visibility === 'public' || v !== 'published')])]}
		<!-- (a sealed text stays sealed until its time) -->
		{@const stays = isSealed(editText) ? `${UNSEAL_MESSAGE} ${SEALED_TIME_MESSAGE}` : ''}
		<form
			bind:this={textFormEl}
			method="post"
			action="?/updateText"
			use:enhance={() => {
				busy = true;
				return async ({ result, update }) => {
					await update({ reset: false });
					await invalidateAll();
					if (result.type !== 'success') resetDraft();
					else if (tdistillates === 'select') tnote = "Published, with no distillates yet. Choosing which to publish happens in the distillate view, which isn't built yet.";
					tdistillates = '';
					busy = false;
				};
			}}
			class="flex flex-col gap-1 text-sm"
		>
			<input type="hidden" name="id" value={editText.id} />
			<input type="hidden" name="title" value={tdraft.title} />
			<input type="hidden" name="personaId" value={tdraft.personaId} />
			<input type="hidden" name="productionStatus" value={tdraft.productionStatus} />
			<input type="hidden" name="visibility" value={tdraft.visibility} />
			<input type="hidden" name="publishAt" value={tdraft.productionStatus === 'sealed' && !isSealed(editText) ? fromLocalInput(tdraft.publishAt) : ''} />
			<input type="hidden" name="distillates" value={tdistillates} />

			<!-- the title: reads as a heading, becomes an input on click -->
			{#if tfield === 'title'}
				<!-- svelte-ignore a11y_autofocus -->
				<input
					autofocus
					bind:value={tdraft.title}
					maxlength="200"
					aria-label="Title"
					onkeydown={(e) => {
						if (e.key === 'Enter') { e.preventDefault(); commitField(); }
						else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelField(); }
					}}
					onblur={commitField}
					class="w-full rounded-md px-2 py-1 text-lg font-semibold"
				/>
			{:else if isSealed(editText)}
				<h2 class="px-2 py-1 text-lg font-semibold" use:tip={SEALED_MESSAGE}>{editText.title}</h2>
			{:else}
				<h2 class="text-lg font-semibold">
					<button type="button" onclick={() => (tfield = 'title')} title="Click to edit" class="w-full cursor-text rounded-md px-2 py-1 text-left hover:bg-taupe2">{editText.title}</button>
				</h2>
			{/if}
			{#if form?.textEditId === editText.id && form?.textMessage}<p role="alert" class="px-2 text-red">{form.textMessage}</p>{/if}

			<dl class="mt-2 flex flex-col gap-0.5">
				{#snippet row(/** @type {'personaId' | 'productionStatus' | 'visibility'} */ key, label, shown, options, locked)}
					<div class="grid grid-cols-[8rem_minmax(0,1fr)] items-center">
						<dt class="px-2 text-grey3">{label}</dt>
						<dd>
							{#if tfield === key}
								<select
									use:dropped
									bind:value={tdraft[key]}
									aria-label={label}
									onchange={commitField}
									onfocusout={(e) => {
										// an open dropdown moves focus onto its options, which is not leaving it
										if (tfield === key && !e.currentTarget.contains(/** @type {Node | null} */ (e.relatedTarget))) cancelField();
									}}
									onkeydown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelField(); } }}
									class="w-full rounded-md px-2 py-1"
								>
									{#each options as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
								</select>
							{:else if locked}
								<span class="block px-2 py-1 text-dark" title={locked}>{shown}</span>
							{:else}
								<button type="button" onclick={() => (tfield = key)} title="Click to edit" class="w-full cursor-pointer rounded-md px-2 py-1 text-left text-dark hover:bg-taupe2">{shown}</button>
							{/if}
						</dd>
					</div>
				{/snippet}
				{@render row('personaId', 'Author', authorName, authorOptions.map((c) => ({ value: c.id, label: c.name })), editText.publicized ? "The author of a published, public text can't be changed" : '')}
				{@render row('productionStatus', 'Production status', tfield === 'publishAt' ? tdraft.productionStatus : editText.productionStatus, statuses.map((v) => ({ value: v, label: v })), editText.publicized ? LOCKED_MESSAGE : follows || stays)}
				{#if editText.type !== 'commentary' && (editText.productionStatus === 'sealed' || tfield === 'publishAt')}
					<div class="grid grid-cols-[8rem_minmax(0,1fr)] items-center">
						<dt class="px-2 text-grey3">Publication time</dt>
						<dd>
							{#if tfield === 'publishAt'}
								<!-- svelte-ignore a11y_autofocus -->
								<input
									type="datetime-local"
									autofocus
									bind:value={tdraft.publishAt}
									aria-label="Publication time"
									onkeydown={(e) => {
										if (e.key === 'Enter') { e.preventDefault(); commitField(); }
										else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelField(); }
									}}
									onblur={commitField}
									class="w-full rounded-md px-2 py-1"
								/>
							{:else if isSealed(editText)}
								<span class="block px-2 py-1 text-dark" use:tip={SEALED_TIME_MESSAGE}>{fmt(editText.publishAt)}</span>
							{:else}
								<button type="button" onclick={() => (tfield = 'publishAt')} use:tip={'Click to edit'} class="w-full cursor-pointer rounded-md px-2 py-1 text-left text-dark hover:bg-taupe2">{editText.publishAt ? fmt(editText.publishAt) : '—'}</button>
							{/if}
						</dd>
					</div>
				{/if}
				{@render row('visibility', 'Visibility', editText.visibility, VISIBILITIES.map((v) => ({ value: v, label: v })), editText.publicized ? LOCKED_MESSAGE : follows)}
				<div class="grid grid-cols-[8rem_minmax(0,1fr)] items-center">
					<dt class="px-2 text-grey3">Type</dt><dd class="px-2 py-1 text-dark">{typeLabel[editText.type] ?? editText.type}</dd>
				</div>
				<div class="grid grid-cols-[8rem_minmax(0,1fr)] items-center">
					<dt class="px-2 text-grey3">Created</dt><dd class="px-2 py-1 text-dark">{fmt(editText.createdAt)}</dd>
				</div>
				<div class="grid grid-cols-[8rem_minmax(0,1fr)] items-center">
					<dt class="px-2 text-grey3">Last changed</dt><dd class="px-2 py-1 text-dark">{fmt(editText.updatedAt)}</dd>
				</div>
			</dl>
			<div class="mt-2 px-2">
				<TagField kind="text" id={editText.id} onchange={invalidateAll} />
			</div>
			{#if askDistillates}<DistillateChoice {busy} onchoose={publishWith} oncancel={() => { askDistillates = false; resetDraft(); }} />{/if}
			{#if tnote}<p role="status" class="mt-2 px-2">{tnote}</p>{/if}
			<p class="mt-2 px-2 text-xs text-grey3">Click a value to change it. Changes save when you leave the field; Esc cancels.</p>
			<div class="mt-3 flex justify-end">
				<button type="button" onclick={() => textDialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
			</div>
		</form>
	{/if}
</dialog>

<!-- what a list is narrowed to, with the way back to all of it; for texts, how many tagged ones are other people's -->
{#snippet tagFilter()}
	{#if tagged}
		<!-- (the tagged texts or commentaries that are other people's are in neither list) -->
		{@const elsewhere = tab === 'Texts' ? tagged.textIds.length - shownOriginals.length : tab === 'Commentaries' ? tagged.commentaryIds.length - shownCommentaries.length : 0}
		<div class="my-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
			<span class="flex min-w-0 items-center gap-1 rounded-full bg-taupe2 py-0.5 pr-1 pl-3">
				<span class="min-w-0 break-words">Tagged “{tagged.name}”</span>
				<button type="button" onclick={() => (taggedId = '')} data-symbolism-keep aria-label="Stop filtering by this tag" use:tip={'Show all'} data-tip-place="below" class="flex size-5 shrink-0 items-center justify-center rounded-full hover:bg-taupe3">×</button>
			</span>
			<button type="button" onclick={() => (tab = 'Tags')} class="rounded-md px-2 py-0.5 hover:bg-taupe2">Back to tags</button>
			{#if elsewhere}
				<span class="text-xs text-grey3">{elsewhere} more {tab === 'Texts' ? (elsewhere === 1 ? "text isn't yours" : "texts aren't yours") : elsewhere === 1 ? "commentary isn't yours" : "commentaries aren't yours"}.</span>
			{/if}
		</div>
	{/if}
{/snippet}

<!-- the global tag sets' credit, under a list that shows any of their tags -->
{#snippet tagCredits(/** @type {{ tags: { global: boolean }[] }[]} */ listed)}
	{#if listed.some((x) => x.tags.some((t) => t.global))}
		<div class="my-2"><TagCredits credits={data.tagCredits} /></div>
	{/if}
{/snippet}

{#snippet viewToggle()}
	<div class="flex gap-1" role="group" aria-label="View">
		<button onclick={() => (view = 'list')} aria-label="List view" aria-pressed={view === 'list'} use:tip={'List view'} class="rounded-md p-1 {view === 'list' ? 'bg-taupe2' : 'hover:bg-taupe2'}">
			<ListUl width={18} height={18} />
		</button>
		<button onclick={() => (view = 'icons')} aria-label="Icon view" aria-pressed={view === 'icons'} use:tip={'Icon view'} class="rounded-md p-1 {view === 'icons' ? 'bg-taupe2' : 'hover:bg-taupe2'}">
			<Grid width={18} height={18} />
		</button>
	</div>
{/snippet}

<!-- the buttons at the end of a row of texts or commentaries -->
{#snippet textActions(t)}
	<!-- a publication or palimpsest is never deleted, nor a text held as a bead (it is repressed, from the text editor); an editor proposes there too -->
	{#if !t.publicized && !t.held && !t.editorOnly}
		<button type="button" onclick={(e) => { e.stopPropagation(); askDelete(t); }} aria-label="Delete {t.title}" use:tip={'Delete'} class="rounded-md p-1 hover:bg-taupe3"><Trash width={18} height={18} /></button>
	{/if}
	<a href="/exejeeze?text={t.id}" onclick={(e) => e.stopPropagation()} aria-label="Open {t.title} in the text editor" use:tip={'Open in the text editor'} class="rounded-md p-1 hover:bg-taupe3"><Edit width={18} height={18} /></a>
{/snippet}

{#snippet addButton()}
	<button
		type="button"
		onclick={() => personaDialog?.showModal()}
		aria-label="Add new persona"
		class="group relative rounded-md p-1 hover:bg-taupe2"
	>
		<Plus width={18} height={18} />
		<span role="tooltip" class="pointer-events-none absolute top-1/2 right-full mr-2 -translate-y-1/2 rounded-md border border-taupe3 bg-taupe1 px-2 py-1 text-xs whitespace-nowrap text-taupe5 opacity-0 shadow-md group-hover:opacity-100 group-focus-visible:opacity-100">Add new persona</span>
	</button>
{/snippet}
