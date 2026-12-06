<script>
	import { DISTILLATE_CHOICES, DISTILLATE_CHOICE_LABELS } from '#lib/distillate.js';

	/**
	 * What someone publishing a text is asked first: the warning that publishing is for good, then what becomes of the
	 * text's distillates (DISTILLATE_CHOICES), or "Not now". Shown in place, in whichever window the text is published from.
	 *
	 * @type {{ onchoose: (choice: string) => void, oncancel: () => void, busy?: boolean }}
	 */
	let { onchoose, oncancel, busy = false } = $props();
</script>

<div role="group" aria-label="What becomes of the distillates" class="raised mt-2 flex flex-col gap-2 rounded-md p-3 text-sm">
	<p>Publishing is for good. A published, public text is locked and can never be deleted, only recanted or burned. Its distillates are published only as you choose here.</p>
	{#each DISTILLATE_CHOICES as c (c)}
		<button type="button" disabled={busy} onclick={() => onchoose(c)} class="rounded-md border border-taupe3 px-3 py-1.5 text-left hover:bg-taupe2">{DISTILLATE_CHOICE_LABELS[c]}</button>
	{/each}
	<button type="button" onclick={oncancel} class="self-end rounded-md px-3 py-1.5 hover:bg-taupe2">Not now</button>
</div>
