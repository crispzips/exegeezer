<script>
	import MultiSelect from '#lib/components/MultiSelect.svelte';
	import PeoplePicker from '#lib/components/PeoplePicker.svelte';
	import TagField from '#lib/components/TagField.svelte';
	import { X } from '@boxicons/svelte';
	import { choosableStatuses, COMMENT_POLICIES, COMMENT_POLICY_LABELS, PRIVILEGES, VISIBILITIES, LOCKED_MESSAGE, SEALED_MESSAGE, SEALED_TIME_MESSAGE, sealWarning } from '#lib/textStatus.js';
	import { FOGS, FOG_LABELS } from '#lib/fog.js';
	import FogPicker from '#lib/components/FogPicker.svelte';
	import { fromLocalInput, toLocalInput } from '#lib/utilities/localTime.js';
	import HelpTerm from '#lib/components/HelpTerm.svelte';
	import DistillateChoice from '#lib/components/DistillateChoice.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';

	/**
	 * A modal for editing a whole text's settings. Open it by setting `request` to `{ id }`; `onsaved()` is called after
	 * a change has been made. Authors change anything open to change; editors propose the status, the visibility and
	 * whom it is circulated to. A change that others have a say in waits for them, and the modal says so.
	 *
	 * @type {{ request: { id: string } | null, onsaved?: () => void }}
	 */
	let { request = $bindable(null), onsaved } = $props();

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	/** @type {any} */
	let info = $state(null);
	/** @typedef {{ userId: string | null, groupId: string | null, privilege: string, name: string }} Share */
	let draft = $state({
		title: '',
		description: '',
		personaIds: /** @type {string[]} */ ([]),
		editors: /** @type {{ id: string, name: string }[]} */ ([]),
		shares: /** @type {Share[]} */ ([]),
		productionStatus: '',
		visibility: '',
		publishAt: '',
		commentPolicy: '',
		fog: 'none',
		initialBeads: /** @type {string[]} */ ([])
	});
	/** the initial tiles are being chosen */
	let picking = $state(false);
	let message = $state('');
	let notice = $state('');
	let busy = $state(false);
	/**
	 * Publishing a text asks first what becomes of its distillates (DistillateChoice): `asking` while the question is
	 * open, and `choice` the answer, until the save it was asked for is sent.
	 */
	let asking = $state(false);
	/** @type {string} */
	let choice = $state('');

	const typeLabel = /** @type {Record<string, string>} */ ({ original: 'Original text', commentary: 'Commentary' });
	const fmt = (/** @type {string} */ iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });

	const editorOnly = $derived(info?.access === 'editor');
	const commentary = $derived(info?.type === 'commentary');
	/** the head of a publication or palimpsest can't change (nor can an editor change it) */
	const fixed = $derived(!!info?.publicized || editorOnly);
	/** nor can a sealed text's title and description; it can't be unsealed, and its time can't be changed */
	const sealed = $derived(!commentary && info?.productionStatus === 'sealed');
	// a private text can't be published; a sealed one stays sealed until its time
	const statuses = $derived([
		...new Set(
			[info?.productionStatus, ...(sealed ? [] : choosableStatuses(!!info?.circulatedAt))].filter((s) => s && (s === info?.productionStatus || draft.visibility === 'public' || s !== 'published'))
		)
	]);

	$effect(() => {
		if (!request || !dialogEl || dialogEl.open) return;
		info = null;
		message = '';
		notice = '';
		dialogEl.showModal();
		load(request.id);
	});

	/** @param {string} id */
	async function load(id) {
		asking = false;
		choice = '';
		try {
			const res = await fetch(`/api/texts/${id}/properties`);
			if (!res.ok) throw new Error(`${res.status}`);
			info = await res.json();
			draft = {
				title: info.title,
				description: info.description,
				personaIds: [...info.personaIds],
				editors: [...info.editorNames],
				shares: info.shares.map((/** @type {Share} */ s) => ({ ...s })),
				productionStatus: info.productionStatus,
				visibility: info.visibility,
				publishAt: toLocalInput(info.publishAt),
				commentPolicy: info.commentPolicy,
				fog: info.fog,
				initialBeads: info.beads.filter((/** @type {{ initial: boolean }} */ b) => b.initial).map((/** @type {{ id: string }} */ b) => b.id)
			};
		} catch {
			message = 'Could not load the text’s settings.';
		}
	}

	/** Choosing fog asks for the initial tiles, unless some are chosen already. */
	function onFog() {
		if (draft.fog !== 'none' && !draft.initialBeads.length) {
			picking = true;
		}
	}

	/** choosing a visibility leaves the status alone, unless it was set to published and the text is made private */
	function onVisibility() {
		if (draft.visibility === 'private' && draft.productionStatus === 'published') draft.productionStatus = sealed ? 'sealed' : info.circulatedAt ? 'manuscript' : 'draft';
	}

	/** @param {string} id @param {string} name @param {'userId' | 'groupId'} kind */
	function addShare(id, name, kind) {
		if (draft.shares.some((s) => s[kind] === id)) return;
		draft.shares = [...draft.shares, { userId: null, groupId: null, [kind]: id, name, privilege: 'read' }];
	}

	async function save() {
		if (!info || busy) return;
		if (!draft.title.trim()) return void (message = 'Enter a title.');
		if (!draft.personaIds.length && !editorOnly) return void (message = 'Choose at least one author.');
		if (info.tessellated && draft.fog !== 'none' && !draft.initialBeads.length) return void (message = 'Choose the initial tiles for the fog.');
		const publishing = !commentary && !info.publicized && draft.productionStatus === 'published' && draft.visibility === 'public';
		// sealing the text (with all its distillates, published at its time)
		const sealing = !commentary && !info.publicized && !sealed && draft.productionStatus === 'sealed';
		const publishAt = sealing ? fromLocalInput(draft.publishAt) : '';
		if (sealing) {
			if (!publishAt || new Date(publishAt) <= new Date()) return void (message = 'Choose a time still to come.');
			if (!confirm(sealWarning(fmt(publishAt)))) return;
		}
		if (publishing && !choice) {
			message = '';
			asking = true;
			return;
		}
		const distillates = publishing ? choice : '';
		asking = false;
		choice = '';
		const circulation = { productionStatus: draft.productionStatus, visibility: draft.visibility, ...(sealing ? { publishAt } : {}), ...(distillates ? { distillates } : {}), shares: draft.shares.map(({ userId, groupId, privilege }) => ({ userId, groupId, privilege })) };
		const body = info.publicized
			? { commentPolicy: draft.commentPolicy }
			: editorOnly
				? circulation
				: {
						title: draft.title,
						description: draft.description,
						personaIds: draft.personaIds,
						editorIds: draft.editors.map((e) => e.id),
						commentPolicy: draft.commentPolicy,
						...(info.tessellated ? { fog: draft.fog, initialBeads: draft.initialBeads } : {}),
						...(commentary ? { shares: circulation.shares } : circulation)
					};
		busy = true;
		message = '';
		notice = '';
		try {
			const res = await fetch(`/api/texts/${info.id}/properties`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
			const answer = await res.json().catch(() => null);
			if (!res.ok) return void (message = answer?.message ?? 'Could not save.');
			onsaved?.();
			if (answer?.done === false) {
				// some of it may have been saved: show the text as it now stands
				await load(info.id);
				return void (notice = answer.message);
			}
			if (distillates === 'select') {
				// (the distillate view, where they are chosen, is still to be built)
				await load(info.id);
				return void (notice = "Published, with no distillates yet. Choosing which to publish happens in the distillate view, which isn't built yet.");
			}
			dialogEl?.close();
		} finally {
			busy = false;
		}
	}

	/** @param {boolean} open */
	async function markAll(open) {
		if (!info || busy) return;
		if (open && !confirm('Make every comment in this commentary public? Where the text it is on has been published, they can then never be changed, hidden or deleted.')) return;
		busy = true;
		message = '';
		notice = '';
		try {
			const res = await fetch(`/api/texts/${info.id}/mark`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ public: open }) });
			const answer = await res.json().catch(() => null);
			if (!res.ok) return void (message = answer?.message ?? 'Could not mark the comments.');
			if (answer?.done === false) return void (notice = answer.message);
			notice = open ? 'Every comment is marked public.' : 'Comments are marked private, except any already in public memory.';
			onsaved?.();
			await load(info.id);
		} finally {
			busy = false;
		}
	}
</script>

<dialog
	bind:this={dialogEl}
	onclick={(e) => { if (e.target === dialogEl) dialogEl?.close(); }}
	onclose={() => (request = null)}
	class="m-auto w-[min(92vw,32rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
>
	{#if request}
		<form onsubmit={(e) => { e.preventDefault(); save(); }} class="flex flex-col gap-2 text-sm">
			<h2 class="text-base font-semibold">Text settings</h2>
			{#if info?.publicized}<p class="text-xs text-grey3">{LOCKED_MESSAGE} Only who may comment, and its tags, can still be changed.</p>{/if}
			{#if sealed}<p class="text-xs text-grey3">{SEALED_MESSAGE} Nor can it be unsealed, or its time changed, and its distillates are sealed with it. It can be deleted.</p>{/if}
			{#if editorOnly && !info.publicized}<p class="text-xs text-grey3">You edit this text. You can propose its status, visibility and circulation; its authors decide.</p>{/if}
			{#if info}
				<label class="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
					<span class="text-grey3"><HelpTerm section="title">Title</HelpTerm></span>
					<input bind:value={draft.title} maxlength="200" disabled={fixed || sealed} class="rounded-md px-2 py-1" />
				</label>
				<label class="grid grid-cols-[8rem_minmax(0,1fr)] items-start gap-2">
					<span class="pt-1 text-grey3"><HelpTerm section="description">Description</HelpTerm></span>
					<textarea bind:value={draft.description} rows="3" maxlength="5000" disabled={fixed || sealed} class="rounded-md px-2 py-1"></textarea>
				</label>
				<div class="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
					<span class="text-grey3"><HelpTerm section="authors">Authors</HelpTerm></span>
					<MultiSelect label="Authors" placeholder="Choose authors" options={info.authorChoices.map((/** @type {{ id: string, name: string }} */ c) => ({ value: c.id, label: c.name }))} bind:value={draft.personaIds} disabled={fixed} />
				</div>
				<div class="grid grid-cols-[8rem_minmax(0,1fr)] items-start gap-2">
					<span class="pt-1 text-grey3"><HelpTerm section="editors">Editors</HelpTerm></span>
					<div class="flex flex-col gap-1">
						{#each draft.editors as e (e.id)}
							<span class="flex items-center justify-between gap-2 rounded-md border border-taupe3 px-2 py-0.5">
								{e.name}
								{#if !fixed}<button type="button" data-symbolism-keep aria-label="Remove {e.name}" onclick={() => (draft.editors = draft.editors.filter((x) => x.id !== e.id))} class="rounded p-0.5 hover:bg-taupe2"><X width={14} height={14} /></button>{/if}
							</span>
						{/each}
						{#if !fixed}
							<PeoplePicker url="/api/search/personae" label="Add a persona as editor" exclude={[...draft.personaIds, ...draft.editors.map((e) => e.id)]} onpick={(p) => (draft.editors = [...draft.editors, p])} />
						{:else if !draft.editors.length}
							<span class="py-1 text-grey3">None</span>
						{/if}
					</div>
				</div>
				{#if commentary}
					<div class="grid grid-cols-[8rem_minmax(0,1fr)] items-start gap-2">
						<span class="pt-1 text-grey3"><HelpTerm section="commentary">Status</HelpTerm></span>
						<div>
							<p class="py-1">{info.productionStatus} · {info.visibility}</p>
							<p class="text-xs text-grey3">A commentary follows the text it is on. Mark comments public or private: public ones are published when that text is.</p>
							{#if !editorOnly && info.productionStatus !== 'burned' && info.productionStatus !== 'recanted'}
								<div class="mt-1 flex gap-2">
									<button type="button" disabled={busy} onclick={() => markAll(true)} class="rounded-md border border-taupe3 px-2 py-1 hover:bg-taupe2">Mark all public</button>
									<button type="button" disabled={busy} onclick={() => markAll(false)} class="rounded-md border border-taupe3 px-2 py-1 hover:bg-taupe2">Mark all private</button>
								</div>
							{/if}
						</div>
					</div>
				{:else}
					<label class="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
						<span class="text-grey3"><HelpTerm section="production-status">Production status</HelpTerm></span>
						{#if info.publicized || sealed}
							<span class="py-1">{info.productionStatus}</span>
						{:else}
							<select bind:value={draft.productionStatus} class="rounded-md px-2 py-1">
								{#each statuses as v (v)}<option value={v}>{v}</option>{/each}
							</select>
						{/if}
					</label>
					{#if !info.publicized && draft.productionStatus === 'sealed'}
						<label class="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
							<span class="text-grey3"><HelpTerm section="publication-time">Publication time</HelpTerm></span>
							{#if sealed}
								<span class="py-1" use:tip={SEALED_TIME_MESSAGE}>{fmt(info.publishAt)}</span>
							{:else}
								<input type="datetime-local" bind:value={draft.publishAt} class="rounded-md px-2 py-1" />
							{/if}
						</label>
					{/if}
					<label class="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
						<span class="text-grey3"><HelpTerm section="visibility">Visibility</HelpTerm></span>
						<select bind:value={draft.visibility} onchange={onVisibility} disabled={info.publicized} class="rounded-md px-2 py-1">
							{#each VISIBILITIES as v (v)}<option value={v}>{v}</option>{/each}
						</select>
					</label>
				{/if}
				{#if !commentary && !info.publicized && draft.visibility === 'private' && draft.productionStatus !== 'published'}
					<div class="grid grid-cols-[8rem_minmax(0,1fr)] items-start gap-2">
						<span class="pt-1 text-grey3"><HelpTerm section="circulate-to">Circulate to</HelpTerm></span>
						<div class="flex flex-col gap-1">
							{#each draft.shares as s, i (s.userId ?? s.groupId)}
								<span class="flex items-center gap-2 rounded-md border border-taupe3 px-2 py-0.5">
									<span class="min-w-0 flex-1 truncate">{s.name}</span>
									<select bind:value={draft.shares[i].privilege} aria-label="What {s.name} may do" class="rounded-md px-1 py-0.5">
										{#each PRIVILEGES as p (p)}<option value={p}>{p}</option>{/each}
									</select>
									<button type="button" data-symbolism-keep aria-label="Remove {s.name}" onclick={() => (draft.shares = draft.shares.filter((_, k) => k !== i))} class="rounded p-0.5 hover:bg-taupe2"><X width={14} height={14} /></button>
								</span>
							{/each}
							<PeoplePicker url="/api/search/users" label="Add a user" exclude={draft.shares.flatMap((s) => (s.userId ? [s.userId] : []))} onpick={(u) => addShare(u.id, u.name, 'userId')} />
							{#if info.groups.length}
								<select aria-label="Add a group" value="" onchange={(e) => { const g = info.groups.find((/** @type {{ id: string }} */ x) => x.id === e.currentTarget.value); if (g) addShare(g.id, `Group: ${g.name}`, 'groupId'); e.currentTarget.value = ''; }} class="rounded-md px-2 py-1">
									<option value="">Add a group…</option>
									{#each info.groups as g (g.id)}<option value={g.id}>{g.name} ({g.members.length})</option>{/each}
								</select>
							{:else}
								<p class="text-xs text-grey3">Groups are made on your profile, under Circulation.</p>
							{/if}
						</div>
					</div>
				{/if}
				<label class="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
					<span class="text-grey3"><HelpTerm section="commenting">Commenting</HelpTerm></span>
					<select bind:value={draft.commentPolicy} disabled={editorOnly} class="rounded-md px-2 py-1">
						{#each COMMENT_POLICIES as v (v)}<option value={v}>{COMMENT_POLICY_LABELS[v]}</option>{/each}
					</select>
				</label>
				{#if info.tessellated}
					<label class="grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-2">
						<span class="text-grey3"><HelpTerm section="fog">Fog</HelpTerm></span>
						<span class="flex items-center gap-2">
							<select bind:value={draft.fog} onchange={onFog} disabled={fixed} class="rounded-md px-2 py-1">
								{#each FOGS as v (v)}<option value={v}>{FOG_LABELS[v]}</option>{/each}
							</select>
							{#if draft.fog !== 'none'}
								<button type="button" disabled={fixed} onclick={() => (picking = true)} class="rounded-md px-2 py-1 hover:bg-taupe2">Initial tiles ({draft.initialBeads.length})…</button>
							{/if}
						</span>
					</label>
				{/if}
				{#if !editorOnly}<TagField kind="text" id={info.id} />{/if}
				<dl class="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-2 gap-y-1">
					<dt class="text-grey3">Type</dt><dd>{typeLabel[info.type] ?? info.type}</dd>
					<dt class="text-grey3">Created</dt><dd>{fmt(info.createdAt)}</dd>
					<dt class="text-grey3">Last changed</dt><dd>{fmt(info.updatedAt)}</dd>
				</dl>
			{:else if !message}
				<p class="text-grey3">Loading…</p>
			{/if}
			{#if message}<p role="alert" class="text-red">{message}</p>{/if}
			{#if notice}<p role="status">{notice}</p>{/if}
			{#if info?.tessellated}
				<FogPicker
					open={picking}
					tessellation={info.tessellation}
					beads={info.beads}
					chosen={draft.initialBeads}
					ondone={(ids) => {
						draft.initialBeads = ids;
						picking = false;
					}}
					oncancel={() => {
						picking = false;
						// (fog with no tiles chosen is not allowed: the choice is put back)
						if (!draft.initialBeads.length) draft.fog = 'none';
					}}
				/>
			{/if}
			{#if asking}<DistillateChoice {busy} onchoose={(c) => { choice = c; save(); }} oncancel={() => (asking = false)} />{/if}
			<div class="mt-2 flex justify-end gap-2" class:hidden={asking}>
				<button type="button" onclick={() => dialogEl?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">{notice ? 'Close' : 'Cancel'}</button>
				<button disabled={!info || busy} class="rounded-md bg-accent px-3 py-1.5 font-medium text-on-accent hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50">{editorOnly ? 'Propose' : 'Save'}</button>
			</div>
		</form>
	{/if}
</dialog>
