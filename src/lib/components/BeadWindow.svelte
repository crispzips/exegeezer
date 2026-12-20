<!--
    A bead, opened. A paragraph bead shows its title, words and description, which are edited where they stand: each is
    saved on leaving it, and Escape puts it back. A paragraph just made and left empty goes again. A text bubble shows
    only what the bubble does, a button that opens its text in a new tab, and its remove button while writing.
-->
<script>
	import { untrack } from 'svelte';
	import { ArrowOutUpRightSquare, Cloud, Lock, LockOpen, Trash } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { LIMITS } from '#lib/limits.js';
	import { joinNames } from '#lib/textStatus.js';
	import StatusIcon from '#lib/components/icons/StatusIcon.svelte';

	/** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
	let { monocle } = $props();
	const { doc, beading } = $derived(monocle);
	const writing = $derived(beading.writing);
	const request = $derived(beading.beadRequest);
	const bead = $derived(request ? doc.beads.find((b) => b.id === request.id) : undefined);

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	let draft = $state({ title: '', text: '', description: '' });
	/** the bead the drafts are of, and what of it has been saved */
	let held = { id: '', title: '', text: '', description: '' };

	$effect(() => {
		const b = bead;
		const el = dialogEl;
		if (!el) return;
		if (!b) {
			held = { id: '', title: '', text: '', description: '' };
			if (el.open) el.close();
			return;
		}
		untrack(() => {
			if (held.id !== b.id) {
				const words = b.kind === 'paragraph' ? { title: b.title, text: b.text, description: b.description } : { title: '', text: '', description: '' };
				held = { id: b.id, ...words };
				draft = { ...words };
			}
			if (!el.open) el.showModal();
		});
	});

	/** Save a field, if it has changed. @param {'title' | 'text' | 'description'} field */
	function save(field) {
		if (!writing || !held.id || draft[field] === held[field]) return;
		held[field] = draft[field];
		beading.editBead(held.id, { [field]: draft[field] });
	}

	/** @param {KeyboardEvent} e @param {'title' | 'text' | 'description'} field */
	function onkeydown(e, field) {
		if (e.key === 'Escape' && draft[field] !== held[field]) {
			// (the window stays open: only this field goes back)
			e.preventDefault();
			e.stopPropagation();
			draft[field] = held[field];
		} else if (e.key === 'Enter' && (field === 'title' || e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			if (field === 'title') save(field);
			else dialogEl?.close();
		}
	}

	function closed() {
		const was = beading.beadRequest;
		// (a bead is read once its window is closed, which is what clears the fog and unlocks what depends on it)
		if (was) beading.visit(was.id);
		if (was && writing && held.id === was.id) {
			for (const field of /** @type {const} */ (['title', 'text', 'description'])) save(field);
			if (was.fresh && !draft.title.trim() && !draft.text.trim() && !draft.description.trim()) beading.send(`/beads/${was.id}`, 'DELETE');
		}
		beading.beadRequest = null;
	}

	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'long' });
	const field = 'w-full rounded-md px-2 py-1';
</script>

<dialog
	bind:this={dialogEl}
	onclose={closed}
	onclick={(e) => e.target === dialogEl && dialogEl?.close()}
	aria-label="Bead"
	class="m-auto max-h-[85vh] w-[min(92vw,36rem)] overflow-y-auto rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
>
	{#if bead}
		<div class="flex flex-col gap-3 text-sm">
			{#if bead.kind === 'paragraph'}
				{#if writing}
					<input bind:value={draft.title} onblur={() => save('title')} onkeydown={(e) => onkeydown(e, 'title')} maxlength={LIMITS.paragraphTitle} aria-label="Title" placeholder="Title" class="{field} text-base font-semibold" />
					<!-- svelte-ignore a11y_autofocus -->
					<textarea bind:value={draft.text} onblur={() => save('text')} onkeydown={(e) => onkeydown(e, 'text')} autofocus maxlength={LIMITS.paragraph} rows="8" aria-label="Paragraph" placeholder="Write the paragraph…" class="{field} [field-sizing:content] max-h-[45vh] min-h-32"></textarea>
					<textarea bind:value={draft.description} onblur={() => save('description')} onkeydown={(e) => onkeydown(e, 'description')} maxlength={LIMITS.paragraphDescription} rows="2" aria-label="Description" placeholder="Description" class={field}></textarea>
				{:else}
					{#if bead.title}<h2 class="text-base font-semibold break-words">{bead.title}</h2>{/if}
					<p class="break-words whitespace-pre-wrap">{bead.text || 'Empty paragraph'}</p>
					{#if bead.description}<p class="break-words whitespace-pre-wrap text-grey3">{bead.description}</p>{/if}
				{/if}
			{:else if bead.kind === 'withheld'}
				<p class="text-grey3">[{doc.standing.productionStatus}]</p>
			{:else if bead.kind === 'shrouded'}
				<p class="flex items-center gap-1 text-base font-semibold"><Cloud width={16} height={16} />In the fog</p>
				<p>This tile is shrouded in fog. It clears once you have read a tile beside it, and until then nothing of what it holds is shown.</p>
				<p class="text-grey3">The beadwork's authors and editors see every tile while writing.</p>
			{:else if bead.kind === 'locked'}
				<p class="flex items-center gap-1 text-base font-semibold"><Lock width={16} height={16} />Locked</p>
				<p>This tile is locked. It opens once you have read the tiles it depends on, and until then nothing of what it holds is shown.</p>
				<p class="text-grey3">The beadwork's authors and editors see every tile while writing.</p>
			{:else if bead.state !== 'confidential'}
				{#if bead.state !== 'open'}
					<p class="flex items-center gap-1 text-grey3"><StatusIcon status={bead.state} />{bead.state === 'burned' ? 'Burned' : 'Recanted'}</p>
				{/if}
				<h2 class="text-base font-semibold break-words">{bead.title}</h2>
				{#if bead.authors.length}<p class="break-words"><span class="font-script text-xs">by</span> {joinNames(bead.authors)}</p>{/if}
				{#if bead.publishedAt}<p class="text-grey3">{day(bead.publishedAt)}</p>{/if}
				<button type="button" onclick={() => beading.openText(bead.textId)} class="mt-1 inline-flex items-center gap-1 self-start rounded-md bg-accent px-3 py-1.5 font-medium text-on-accent hover:bg-accent/90"><ArrowOutUpRightSquare width={16} height={16} />Open in a new tab</button>
			{:else}
				<p class="flex items-center gap-1 font-semibold"><Lock width={16} height={16} />Confidential</p>
			{/if}
			<div class="mt-1 flex items-center justify-between gap-2">
				{#if writing}
					<div class="flex items-center gap-1">
						<button type="button" onclick={() => beading.requestRemove(bead.id)} aria-label="Remove bead" use:tip={'Remove bead'} data-tip-place="below" class="inline-flex items-center justify-center rounded-md p-1 hover:bg-taupe2"><Trash /></button>
						{#if bead.kind === 'paragraph'}
							{@const locked = doc.locks.is(bead.paragraphId)}
							<button type="button" onclick={() => doc.locks.toggle(bead.paragraphId)} aria-label={locked ? 'Unlock paragraph' : 'Lock paragraph'} aria-pressed={locked} use:tip={locked ? 'Unlock' : 'Lock'} data-tip-place="below" class="inline-flex items-center justify-center rounded-md p-1 hover:bg-taupe2">{#if locked}<Lock />{:else}<LockOpen />{/if}</button>
						{/if}
					</div>
				{:else}<span></span>{/if}
				<button type="button" onclick={() => dialogEl?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
			</div>
		</div>
	{/if}
</dialog>
