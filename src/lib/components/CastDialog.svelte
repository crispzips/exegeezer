<script>
	import { Check, X } from '@boxicons/svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import { cast } from '#lib/cast.svelte.js';

	/** Asks, as a text is imported, whether its characters are to be found (see cast.svelte.js). Mounted once, in the root layout. */

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	const r = $derived(cast.request);

	$effect(() => {
		if (r && dialogEl && !dialogEl.open) dialogEl.showModal();
		if (!r && dialogEl?.open) dialogEl.close();
	});
</script>

<dialog bind:this={dialogEl} onclose={() => cast.request && cast.answer(false)} aria-labelledby="cast-title" class="raised m-auto w-[min(92vw,28rem)] rounded-lg p-5 text-dark backdrop:bg-black/40">
	{#if r?.notice}
		<p id="cast-title" class="text-sm" role="status">{r.notice}</p>
		<div class="mt-4 flex justify-end">
			<IconButton icon={Check} label="Continue" variant="primary" place="below" onclick={() => cast.answer(true)} />
		</div>
	{:else if r}
		<h2 id="cast-title" class="text-base font-semibold">Does this text have characters?</h2>
		<p class="mt-2 text-sm">If it does, they can be identified and given their speeches automatically.</p>
		<div class="mt-4 flex justify-end gap-2">
			<IconButton icon={X} label="No" variant="outline" place="below" onclick={() => cast.answer(false)} />
			<IconButton icon={Check} label="Yes, find them" variant="primary" place="below" onclick={() => cast.answer(true)} />
		</div>
	{/if}
</dialog>
