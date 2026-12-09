<!--
    A linkage between two neighboring beads, opened: its direction, title, description and tags, all optional. While
    writing they are changed where they stand: the words are saved on leaving them (Escape puts them back), and the
    direction and tags as they are chosen.
-->
<script>
	import { untrack } from 'svelte';
	import { Unlink } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { LIMITS } from '#lib/limits.js';
	import TagField from '#lib/components/TagField.svelte';

	/** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
	let { monocle } = $props();
	const { doc, beading } = $derived(monocle);
	const writing = $derived(beading.writing);
	const linkage = $derived(beading.linkRequest ? doc.linkages.find((l) => l.id === beading.linkRequest?.id) : undefined);

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	let draft = $state({ title: '', description: '' });
	let held = { id: '', title: '', description: '' };

	$effect(() => {
		const l = linkage;
		const el = dialogEl;
		if (!el) return;
		if (!l) {
			held = { id: '', title: '', description: '' };
			if (el.open) el.close();
			return;
		}
		untrack(() => {
			if (held.id !== l.id) {
				held = { id: l.id, title: l.title, description: l.description };
				draft = { title: l.title, description: l.description };
			}
			if (!el.open) el.showModal();
		});
	});

	/** a bead, named in few words @param {string | undefined} id */
	function named(id) {
		const b = doc.beads.find((x) => x.id === id);
		if (!b) return 'A bead';
		const words = b.kind === 'paragraph' ? b.title || b.text || 'Empty paragraph' : b.kind === 'withheld' ? `[${doc.standing.productionStatus}]` : b.kind === 'locked' ? 'Locked' : b.kind === 'shrouded' ? 'In the fog' : b.state === 'confidential' ? 'Confidential' : b.title;
		return words.length > 40 ? `${words.slice(0, 40).trimEnd()}…` : words;
	}
	const one = $derived(named(linkage?.a));
	const other = $derived(named(linkage?.b));
	const directions = $derived([
		['none', 'No direction'],
		['ab', `${one} → ${other}`],
		['ba', `${other} → ${one}`],
		['both', 'Both ways']
	]);

	/** @param {'title' | 'description'} field */
	function save(field) {
		if (!writing || !held.id || draft[field] === held[field]) return;
		held[field] = draft[field];
		beading.editLinkage(held.id, { [field]: draft[field] });
	}

	/** @param {KeyboardEvent} e @param {'title' | 'description'} field */
	function onkeydown(e, field) {
		if (e.key === 'Escape' && draft[field] !== held[field]) {
			e.preventDefault();
			e.stopPropagation();
			draft[field] = held[field];
		} else if (e.key === 'Enter' && field === 'title') {
			e.preventDefault();
			save(field);
		}
	}

	function closed() {
		if (beading.linkRequest && held.id === beading.linkRequest.id) {
			save('title');
			save('description');
		}
		beading.linkRequest = null;
	}

	const field = 'w-full rounded-md px-2 py-1';
</script>

<dialog
	bind:this={dialogEl}
	onclose={closed}
	onclick={(e) => e.target === dialogEl && dialogEl?.close()}
	aria-label="Linkage"
	class="m-auto max-h-[85vh] w-[min(92vw,30rem)] overflow-y-auto rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
>
	{#if linkage}
		<div class="flex flex-col gap-3 text-sm">
			<p class="text-xs break-words text-grey3">Linkage between “{one}” and “{other}”</p>
			{#if writing}
				<input bind:value={draft.title} onblur={() => save('title')} onkeydown={(e) => onkeydown(e, 'title')} maxlength={LIMITS.linkageTitle} aria-label="Title" placeholder="Title" class="{field} text-base font-semibold" />
				<textarea bind:value={draft.description} onblur={() => save('description')} onkeydown={(e) => onkeydown(e, 'description')} maxlength={LIMITS.linkageDescription} rows="3" aria-label="Description" placeholder="Description" class={field}></textarea>
				<fieldset class="flex flex-col gap-1">
					<legend class="mb-1 text-grey3">Direction</legend>
					{#each directions as [value, name] (value)}
						<label class="flex items-center gap-2">
							<input type="radio" name="direction" {value} checked={linkage.direction === value} onchange={() => beading.editLinkage(linkage.id, { direction: value })} class="accent-accent" />
							<span class="break-words">{name}</span>
						</label>
					{/each}
				</fieldset>
				{#key linkage.id}<TagField kind="linkage" id={linkage.id} onchange={() => beading.reload()} />{/key}
			{:else}
				{#if linkage.title}<h2 class="text-base font-semibold break-words">{linkage.title}</h2>{/if}
				{#if linkage.description}<p class="break-words whitespace-pre-wrap">{linkage.description}</p>{/if}
				{#if linkage.direction !== 'none'}<p class="break-words">{directions.find(([v]) => v === linkage.direction)?.[1]}</p>{/if}
				{#if linkage.tags.length}
					<ul class="flex flex-wrap gap-1" aria-label="Tags">
						{#each linkage.tags as name (name)}<li class="rounded-full bg-taupe2 px-2 py-0.5 text-xs">{name}</li>{/each}
					</ul>
				{/if}
				{#if !linkage.title && !linkage.description && !linkage.tags.length && linkage.direction === 'none'}<p class="text-grey3">These beads are linked, with nothing more said.</p>{/if}
			{/if}
			<div class="mt-1 flex items-center justify-between gap-2">
				{#if writing}
					<button type="button" onclick={() => beading.requestUnlink(linkage.id)} aria-label="Break linkage" use:tip={'Break linkage'} data-tip-place="below" class="inline-flex items-center justify-center rounded-md p-1 hover:bg-taupe2"><Unlink /></button>
				{:else}<span></span>{/if}
				<button type="button" onclick={() => dialogEl?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
			</div>
		</div>
	{/if}
</dialog>
