<script>
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { Edit, Filter } from '@boxicons/svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import CharacterChit from '#lib/components/CharacterChit.svelte';
	import CharacterLookDialog from '#lib/components/monocle/CharacterLookDialog.svelte';
	import { characterLooks } from '#lib/utilities/characterLooks.js';

	/**
	 * The characters of a multivocal text, as bubbles of their names, each in its own accent colour of the theme (the same one as in the
	 * characters view; see `characterHues`), as large as the character is prominent (paragraphs spoken), the most prominent first. Hovering a bubble says how many paragraphs the character speaks.
	 * Clicking a bubble filters the text to that character's paragraphs; clicking more adds them, and clicking again takes one out (`only`).
	 * In writing mode (`editable`), hovering also brings up a button at the bubble's top right, which sets the character's picture, colour and initials in this text.
	 *
	 * @type {{
	 *   open: boolean, title: string, textId?: string | null, editable?: boolean, only?: string[],
	 *   characters: { id: string, name: string, story: string | null, speeches: number, image?: string | null, color?: string | null, initials?: string | null }[],
	 *   onlook?: (characterId: string, look: { image: string | null, color: string | null, initials: string | null }) => void
	 * }}
	 */
	let { open = $bindable(false), title, textId = null, editable = false, only = $bindable([]), characters, onlook } = $props();

	/** @param {string} id */
	const toggle = (id) => (only = only.includes(id) ? only.filter((x) => x !== id) : [...only, id]);

	/** whose looks are being set */
	let editing = $state(/** @type {string | null} */ (null));
	const edited = $derived(characters.find((c) => c.id === editing) ?? null);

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
	/** each character's colour, initials and picture, by id */
	const looks = $derived(characterLooks(characters));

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
			<div class="flex items-center justify-between gap-2">
				<h2 class="text-base font-semibold">Characters in {title}</h2>
				{#if only.length}<IconButton icon={Filter} label="Show everyone" place="below" class="bg-taupe3" onclick={() => (only = [])} />{/if}
			</div>
			<ul class="flex flex-wrap items-center gap-2">
				{#each ranked as c (c.id)}
					{@const look = looks.get(c.id)}
					{#if look}
						<li class="group relative">
							<button type="button" onclick={() => toggle(c.id)} aria-pressed={only.includes(c.id)} use:tip={`${c.speeches} ${c.speeches === 1 ? 'paragraph' : 'paragraphs'}`} style="background: {look.background}; color: {look.ink}; font-size: {size(c.speeches).toFixed(2)}rem" class="flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 leading-tight font-medium {only.includes(c.id) ? 'ring-2 ring-offset-2' : only.length ? 'opacity-40' : ''}">
								{#if look.image}<CharacterChit {look} size={24} />{/if}
								{c.name}
							</button>
							{#if editable}
								<button type="button" onclick={() => (editing = c.id)} aria-label="Edit {c.name}" use:tip={'Edit'} data-tip-place="below" class="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full border border-taupe3 bg-taupe1 text-dark opacity-0 shadow-sm group-focus-within:opacity-100 group-hover:opacity-100"><Edit width={13} height={13} /></button>
							{/if}
						</li>
					{/if}
				{/each}
			</ul>
		</div>
	{/if}
</dialog>

{#if open && editable && textId && edited}
	{#key edited.id}
		<CharacterLookDialog {textId} character={edited} {characters} onsaved={(look) => onlook?.(edited.id, look)} onclose={() => (editing = null)} />
	{/key}
{/if}
