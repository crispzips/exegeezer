<script>
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { characterHues } from '#lib/utilities/characterHues.js';

	/**
	 * The characters of a multivocal text, as bubbles of their names, each in its own accent colour of the theme (the same one as in the
	 * characters view; see `characterHues`), as large as the character is prominent (paragraphs spoken), the most prominent first. Hovering a bubble says how many paragraphs the character speaks.
	 *
	 * @type {{ open: boolean, title: string, characters: { id: string, name: string, story: string | null, speeches: number }[] }}
	 */
	let { open = $bindable(false), title, characters } = $props();

	/** the smallest and largest name, in rem: a character's size follows how many paragraphs it speaks, between the least and the most in this text */
	const SMALLEST = 0.8;
	const LARGEST = 2.2;

	/** the characters from the most prominent (most paragraphs spoken) down; ties in alphabetical order */
	const ranked = $derived([...characters].sort((a, b) => b.speeches - a.speeches || a.name.localeCompare(b.name)));
	const most = $derived(Math.max(1, ...characters.map((c) => c.speeches)));
	const least = $derived(Math.min(most, ...characters.map((c) => c.speeches)));
	/** (by the square root, so a few chatty characters don't shrink all the rest to nothing) @param {number} speeches */
	const size = (speeches) => (most === least ? (SMALLEST + LARGEST) / 2 : SMALLEST + (LARGEST - SMALLEST) * ((Math.sqrt(speeches) - Math.sqrt(least)) / (Math.sqrt(most) - Math.sqrt(least))));

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	/** each character's hue, by id */
	const hues = $derived(characterHues(characters));

	$effect(() => {
		if (!dialogEl) return;
		if (open && !dialogEl.open) {
			dialogEl.showModal();
		} else if (!open && dialogEl.open) dialogEl.close();
	});
</script>

<dialog
	bind:this={dialogEl}
	onclick={(e) => { if (e.target === dialogEl) dialogEl?.close(); }}
	onclose={() => (open = false)}
	aria-label="Characters"
	class="m-auto w-[min(92vw,34rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
>
	{#if open}
		<div class="flex flex-col gap-3 text-sm">
			<h2 class="text-base font-semibold">Characters in {title}</h2>
			<ul class="flex flex-wrap items-center gap-2">
				{#each ranked as c (c.id)}
					<li
						use:tip={`${c.speeches} ${c.speeches === 1 ? 'paragraph' : 'paragraphs'}`}
						style="background: var(--color-{hues.get(c.id) ?? 'violet'}); color: var(--color-on-hue); font-size: {size(c.speeches).toFixed(2)}rem"
						class="rounded-full px-3 py-1 leading-tight font-medium"
					>{c.name}</li>
				{/each}
			</ul>
		</div>
	{/if}
</dialog>
