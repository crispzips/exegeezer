<script>
	import TagBubbles from '#lib/components/TagBubbles.svelte';

	/**
	 * A text's or commentary's properties, to look at. Opened with `open(textId)`. It links to the text only where the
	 * viewer may open it.
	 *
	 * @type {{ texts: {
	 *   id: string, title: string, type: string, author: string | null, productionStatus: string, visibility: string,
	 *   createdAt: string, updatedAt: string, open: boolean, tags: { id: string, name: string }[]
	 * }[] }}
	 */
	let { texts } = $props();

	/** @type {HTMLDialogElement | undefined} */
	let dialog = $state();
	let openId = $state('');
	const text = $derived(texts.find((x) => x.id === openId));
	export function open(/** @type {string} */ id) {
		openId = id;
		dialog?.showModal();
	}
	const fmt = (/** @type {string} */ iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
	/** @type {Record<string, string>} */
	const typeLabel = { original: 'Original text', commentary: 'Commentary' };
</script>

<dialog
	bind:this={dialog}
	onclick={(e) => { if (e.target === dialog) dialog?.close(); }}
	aria-label={text ? `Text: ${text.title}` : 'Text'}
	class="m-auto max-h-[85vh] w-[min(92vw,28rem)] overflow-y-auto rounded-lg border border-taupe2 bg-taupe1 text-dark backdrop:bg-black/40"
>
	{#if text}
		<div class="flex flex-col gap-3 p-5 text-sm">
			<h2 class="text-lg font-semibold break-words">{text.title}</h2>
			<dl class="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-2 gap-y-2">
				<dt class="text-grey3">Author</dt><dd>{text.author ?? '—'}</dd>
				<dt class="text-grey3">Production status</dt><dd>{text.productionStatus}</dd>
				<dt class="text-grey3">Visibility</dt><dd>{text.visibility}</dd>
				<dt class="text-grey3">Type</dt><dd>{typeLabel[text.type] ?? text.type}</dd>
				<dt class="text-grey3">Created</dt><dd>{fmt(text.createdAt)}</dd>
				<dt class="text-grey3">Last changed</dt><dd>{fmt(text.updatedAt)}</dd>
			</dl>
			{#if text.tags.length}
				<div><span class="text-grey3">Tags</span><TagBubbles tags={text.tags} /></div>
			{/if}
			<div class="flex items-center justify-between gap-2">
				{#if text.open}
					<a href="/exejeeze?text={text.id}" class="rounded-md border border-taupe3 bg-taupe2 px-3 py-1.5 font-medium hover:bg-taupe3">Open in the text editor</a>
				{:else}
					<p class="text-xs text-grey3">It is private to others, so you can't open it.</p>
				{/if}
				<button type="button" onclick={() => dialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
			</div>
		</div>
	{/if}
</dialog>
