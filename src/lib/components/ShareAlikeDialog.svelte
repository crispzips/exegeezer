<script>
	import { shareAlike, CONFLICT_MESSAGE } from '#lib/shareAlike.svelte.js';

	/**
	 * Tells the user, before works under a ShareAlike licence come into a text, that the text will carry that licence
	 * and why the law requires it; or, when the text already carries the other ShareAlike licence, that it can't.
	 * Mounted once, in the root layout; opened by `shareAlike.agree` (shareAlike.svelte.js).
	 */

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	const r = $derived(shareAlike.request);
	const nc = $derived(r?.license?.id === 'by-nc-sa');

	$effect(() => {
		if (r && dialogEl && !dialogEl.open) dialogEl.showModal();
		if (!r && dialogEl?.open) dialogEl.close();
	});

	/** @param {MouseEvent} e */
	function onBackdrop(e) {
		if (e.target === dialogEl) dialogEl?.close();
	}
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the licence link leaves the app for an outside site -->
<dialog bind:this={dialogEl} onclick={onBackdrop} onclose={() => shareAlike.request && shareAlike.answer(false)} aria-labelledby="share-alike-title" class="raised m-auto w-[min(92vw,34rem)] rounded-lg p-5 text-dark backdrop:bg-black/40">
	{#if r?.conflict}
		<h2 id="share-alike-title" class="text-base font-semibold">These licences can't be combined</h2>
		<p class="mt-2 text-sm">{CONFLICT_MESSAGE}</p>
		<div class="mt-4 flex justify-end">
			<button type="button" onclick={() => shareAlike.answer(false)} class="rounded-md px-3 py-1.5 text-sm hover:bg-taupe2">Close</button>
		</div>
	{:else if r?.license}
		<h2 id="share-alike-title" class="text-base font-semibold">This text will be licensed {r.license.name}</h2>
		<div class="mt-2 space-y-2 text-sm">
			<p>
				{r.works.length > 1 ? 'These works are' : 'This work is'} published under a Creative Commons {nc ? 'Attribution-NonCommercial-ShareAlike' : 'Attribution-ShareAlike'} licence:
				<em>{r.works.join('; ')}</em>.
			</p>
			<p>
				The licence is what makes it lawful for you to copy and adapt {r.works.length > 1 ? 'them' : 'it'}, and it gives that permission on one condition: whatever you make from {r.works.length > 1 ? 'them' : 'it'} must be offered to others under the same licence. Using {r.works.length > 1 ? 'them' : 'it'} without keeping that condition would infringe the authors’ copyright, and breaking it ends your permission to use {r.works.length > 1 ? 'them' : 'it'} at all.
			</p>
			<p>
				So this text will carry <a href={r.license.url} target="_blank" rel="noopener noreferrer" class="underline">{r.license.name}</a>, and keep it, as will its forks and anything copied from it. Anyone who receives it may copy, adapt and share what you write in it{nc ? ', though not for commercial purposes,' : ', commercially too,'} as long as they credit you and the original authors and share alike.
			</p>
			<p>The licence asks nothing of a text no one else receives: it applies once you circulate or publish it. The original authors are credited in the text’s imported details.</p>
			<p class="text-xs text-grey3">This is a summary, not legal advice; the licence’s own terms govern.</p>
		</div>
		<div class="mt-4 flex justify-end gap-2">
			<button type="button" onclick={() => shareAlike.answer(false)} class="rounded-md px-3 py-1.5 text-sm hover:bg-taupe2">Cancel</button>
			<button type="button" onclick={() => shareAlike.answer(true)} class="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-on-accent hover:bg-accent/90">Accept the licence</button>
		</div>
	{/if}
</dialog>
