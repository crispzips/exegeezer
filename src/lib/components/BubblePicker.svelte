<script>
	import TextChoices from '#lib/components/TextChoices.svelte';

	/**
	 * Chooses a text in Exegeezer to make a text bubble of: any the user may read, found by its title. Open it by setting
	 * `open` to true; `onchoose` is given the chosen text's id.
	 *
	 * @type {{ open: boolean, textId: string | null, onchoose: (id: string) => void, onclose: () => void }}
	 */
	let { open, textId, onchoose, onclose } = $props();

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();

	$effect(() => {
		if (open && dialogEl && !dialogEl.open) dialogEl.showModal();
		else if (!open && dialogEl?.open) dialogEl.close();
	});
</script>

<dialog
	bind:this={dialogEl}
	{onclose}
	onclick={(e) => e.target === dialogEl && dialogEl?.close()}
	class="m-auto h-[70vh] w-[min(92vw,34rem)] overflow-hidden rounded-lg border border-taupe2 bg-taupe1 p-4 text-dark backdrop:bg-black/40 open:flex open:flex-col"
>
	<div class="flex shrink-0 items-center justify-between gap-2">
		<h2 class="text-base font-semibold">Add a text bubble</h2>
		<button type="button" onclick={() => dialogEl?.close()} aria-label="Close" class="rounded-md px-2 py-1 text-lg leading-none hover:bg-taupe2">×</button>
	</div>
	{#if open}<TextChoices {textId} {onchoose} />{/if}
</dialog>
