<!--
    Loads one paragraph from a public linear text in Exegeezer into a bead (nothing is copied from a private text): choose a text, then a paragraph, on its map or in
    the text beside it. It opens at the text and place of the paragraph loaded last time (remembered on this device).
    Front and back matter play no part: the whole text is offered alike.
-->
<script>
	import { untrack } from 'svelte';
	import { Swatch } from '@boxicons/svelte';
	import MapModal from '#lib/components/MapModal.svelte';
	import ParagraphViewer from '#lib/components/ParagraphViewer.svelte';
	import TextChoices from '#lib/components/TextChoices.svelte';

	/**
	 * Open it by setting `open` to true. `onchoose` is given the paragraph chosen.
	 *
	 * @type {{ open: boolean, textId: string | null, onchoose: (from: { textId: string, paragraphId: string }) => void, onclose: () => void }}
	 */
	let { open, textId, onchoose, onclose } = $props();

	const REMEMBER = 'exegeezer.beadSource';

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	/** the text loaded, or null while one is being chosen @type {{ id: string, title: string, items: any[] } | null} */
	let source = $state.raw(null);
	let loading = $state(false);
	let message = $state('');
	/** the paragraph chosen @type {string | null} */
	let chosen = $state(null);
	/** where the last load left off, in the text it was in @type {string | null} */
	let from = $state(null);
	/** where the text jumps to: where the map was clicked, or where the last load left off @type {string | null} */
	let spot = $state(null);
	/** which opening or choosing an answer belongs to */
	let asked = 0;

	const markdown = $derived(!!source?.items.some((p) => p.level > 0));
	const picked = $derived(new Set(chosen ? [chosen] : []));

	$effect(() => {
		if (open && dialogEl && !dialogEl.open) {
			dialogEl.showModal();
			untrack(reopen);
		} else if (!open && dialogEl?.open) dialogEl.close();
	});

	/** @returns {{ textId: string, paragraphId: string } | null} */
	function remembered() {
		try {
			const saved = JSON.parse(localStorage.getItem(REMEMBER) ?? 'null');
			return typeof saved?.textId === 'string' && typeof saved?.paragraphId === 'string' ? saved : null;
		} catch {
			return null;
		}
	}

	/** start where the last load left off, or by choosing a text */
	function reopen() {
		source = null;
		message = '';
		const last = remembered();
		if (last) load(last.textId, last.paragraphId);
		else {
			asked++;
			loading = false;
		}
	}

	/** another text */
	function back() {
		asked++;
		source = null;
		loading = false;
		message = '';
	}

	/** @param {string} id @param {string | null} [at] a paragraph to open at */
	async function load(id, at = null) {
		const mine = ++asked;
		loading = true;
		message = '';
		chosen = null;
		spot = null;
		from = null;
		try {
			const res = await fetch(`/api/texts/${id}`);
			if (!res.ok) throw new Error(`${res.status}`);
			const text = await res.json();
			if (mine !== asked) return;
			if (text.tessellation || text.visibility !== 'public' || text.productionStatus === 'burned' || (text.productionStatus === 'recanted' && text.access === 'reader')) throw new Error('nothing to load');
			// (without their front and back matter marks, the map and the text show every part alike)
			const items = text.items.map((/** @type {any} */ p, /** @type {number} */ i) => ({ ...p, frontmatter: false, backmatter: false, originalIndex: i }));
			if (!items.some((/** @type {any} */ p) => p.level === 0)) {
				source = null;
				message = `“${text.title}” has no paragraphs.`;
				return;
			}
			from = items.some((/** @type {any} */ p) => p.id === at) ? at : null;
			spot = from; // the text opens there
			source = { id: text.id, title: text.title, items };
		} catch (err) {
			if (mine !== asked) return;
			console.warn('Could not load the text', err);
			source = null;
			message = at ? 'The text you last loaded from can no longer be loaded. Choose another.' : 'Could not load that text.';
		} finally {
			if (mine === asked) loading = false;
		}
	}

	/** whether an id is a paragraph of the loaded text (headings can't be loaded) @param {string} id */
	const isParagraph = (id) => !!source?.items.some((p) => p.id === id && p.level === 0);

	/** a click in the text @param {string} id */
	function chooseInText(id) {
		if (!isParagraph(id)) return;
		chosen = id;
		spot = null;
	}

	/** a click on the map: the text goes there, and a paragraph is chosen @param {string} id @param {boolean} paragraph */
	function chooseOnMap(id, paragraph) {
		if (paragraph) chosen = id;
		spot = id;
	}

	function seed() {
		if (!source || !chosen) return;
		const picked = { textId: source.id, paragraphId: chosen };
		try {
			localStorage.setItem(REMEMBER, JSON.stringify(picked));
		} catch {
			// storage is blocked: nothing is remembered
		}
		onchoose(picked);
	}
</script>

<dialog
	bind:this={dialogEl}
	{onclose}
	onclick={(e) => e.target === dialogEl && dialogEl?.close()}
	aria-label="Load a paragraph from Exegeezer"
	class="m-auto {source ? 'h-[80vh] w-[min(94vw,88rem)]' : 'h-[70vh] w-[min(92vw,34rem)]'} overflow-hidden rounded-lg border border-taupe2 bg-taupe1 p-4 text-dark backdrop:bg-black/40 open:flex open:flex-col"
>
	{#if open}
		<div class="flex shrink-0 items-center justify-between gap-2">
			<h2 class="truncate text-base font-semibold">{source ? source.title : 'Load a paragraph from Exegeezer'}</h2>
			<div class="flex shrink-0 items-center gap-2">
				{#if source}
					<button type="button" onclick={back} class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm hover:bg-taupe2"><Swatch width={16} height={16} />Another text</button>
				{/if}
				<button type="button" onclick={() => dialogEl?.close()} aria-label="Close" class="rounded-md px-2 py-1 text-lg leading-none hover:bg-taupe2">×</button>
			</div>
		</div>
		{#if message}<p role="alert" class="mt-2 shrink-0 text-sm text-red">{message}</p>{/if}

		{#if loading}
			<p class="mt-3 text-sm text-grey3">Loading…</p>
		{:else if source}
			<section class="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-taupe2">
				<header class="flex shrink-0 items-center justify-between gap-3 border-b border-taupe2 bg-taupe2 px-3 py-2">
					<h3 class="text-sm font-semibold">Preview<span class="ml-2 font-normal text-grey3">{chosen ? '— one paragraph chosen' : '— choose one paragraph'}</span></h3>
					<button type="button" onclick={seed} disabled={!chosen} class="rounded-md bg-accent px-3 py-1 text-xs font-medium text-on-accent hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-accent">Seed a bead</button>
				</header>
				{#key source.id}
					<div class="flex min-h-0 flex-1">
						<aside aria-label="Map" class="flex w-2/5 min-w-64 shrink-0 flex-col border-r border-taupe2 p-3">
							<MapModal mode="pick" open={true} title={source.title} paragraphs={source.items} {chosen} focus={chosen ?? from} onpickitem={chooseOnMap} />
						</aside>
						<div class="min-h-0 min-w-0 flex-1">
							<ParagraphViewer paragraphs={source.items} {markdown} zoom={0.75} jumpToId={spot} {picked} oncomment={chooseInText} emphasizeFirst={false} empty="" />
						</div>
					</div>
				{/key}
			</section>
		{:else}
			<p class="mt-2 shrink-0 text-xs text-grey3">Only public texts can be loaded from.</p>
			<TextChoices {textId} linear onchoose={(id) => load(id)} />
		{/if}
	{/if}
</dialog>
