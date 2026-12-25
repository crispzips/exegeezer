<!-- Stage: a multivocal text played a paragraph at a time. Each character is a chit (a circle in their colour, with their
     initials) which stands on the stage or waits backstage, and moves between the two as the stage directions say (see
     stageDirections.js). The line of the slide comes out of its speaker's chit as a bubble; a stage direction comes out of a
     chit of its own. Read-only. The arrow keys, or the buttons at the bottom right, step through. -->
<script>
	import { untrack } from 'svelte';
	import { ArrowLeft, ArrowRight } from '@boxicons/svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { definitionsOf, renderMarkdown } from '#lib/utilities/renderMarkdown.js';
	import CharacterChit from '#lib/components/CharacterChit.svelte';
	import { characterLooks } from '#lib/utilities/characterLooks.js';
	import { stageScript } from '#lib/utilities/stageDirections.js';

	/**
	 * @type {{
	 *   paragraphs: { id: string, text: string, level?: number, characterId?: string }[],
	 *   characters: { id: string, name: string, speeches: number, image?: string | null, color?: string | null, initials?: string | null }[],
	 *   only?: string[],
	 *   focusId?: string | null,
	 *   onfocusitem?: (id: string) => void
	 * }}
	 */
	let { paragraphs, characters, only = [], focusId = null, onfocusitem } = $props();

	// read from the whole text, so who is on stage stays right; filtered, only the chosen speakers' slides are played
	const slides = $derived(stageScript(paragraphs, characters).filter((s) => !only.length || (s.speaker && only.includes(s.speaker))));
	const looks = $derived(characterLooks(characters));
	const names = $derived(new Map(characters.map((c) => [c.id, c.name])));
	const definitions = $derived(definitionsOf(paragraphs));

	// opens at the paragraph last looked at
	let at = $state(untrack(() => Math.max(0, slides.findIndex((s) => s.id === focusId))));
	const index = $derived(Math.min(at, Math.max(0, slides.length - 1)));
	const slide = $derived(slides[index]);

	/** @param {number} by */
	function step(by) {
		const next = Math.min(slides.length - 1, Math.max(0, index + by));
		if (next === index) return;
		at = next;
		onfocusitem?.(slides[next].id);
	}

	/** @param {KeyboardEvent} e */
	function onkeydown(e) {
		if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
		if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"], dialog, [role="dialog"]')) return;
		const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
		if (!by) return;
		e.preventDefault();
		step(by);
	}

	// the floor plan, in pixels: the stage above, backstage below, each chit placed in one or the other
	let width = $state(0);
	let height = $state(0);
	const PAD = 12;
	const GAP = 10;
	/** the room a box's name takes, and the room the buttons take at the foot of the stage */
	const LABEL = 24;
	const BUTTONS = 44;
	const size = $derived(characters.length > 24 ? 40 : 52);
	const perRow = $derived(Math.max(1, Math.floor((width - 4 * PAD + GAP) / (size + GAP))));
	/** a play with voices from offstage keeps room backstage for their bubbles, so they cover no one on stage */
	const voices = $derived(slides.some((s) => s.offstage) ? 110 : 0);
	const backHeight = $derived(LABEL + Math.ceil(characters.length / perRow) * (size + GAP) + PAD + voices);
	const backTop = $derived(Math.max(0, height - PAD - backHeight));
	const stageHeight = $derived(Math.max(0, backTop - 2 * PAD));

	/** the stage directions' chit stands at the foot of the stage, on the left */
	const sdTop = $derived(PAD + stageHeight - PAD - size);
	/** chits to a row on stage: fewer than backstage, to leave the stage directions their corner */
	const perStage = $derived(Math.max(1, perRow - 2));

	/** where `n` chits stand: centred rows, the last row the lowest @param {number} n @param {number} floor the bottom of the last row */
	function rows(n, floor) {
		const count = Math.ceil(n / perStage);
		return Array.from({ length: n }, (_, i) => {
			const row = Math.floor(i / perStage);
			const inRow = row === count - 1 ? n - row * perStage : perStage;
			return { x: (width - inRow * (size + GAP) + GAP) / 2 + (i % perStage) * (size + GAP), y: floor - (count - row) * (size + GAP) + GAP };
		});
	}

	const places = $derived.by(() => {
		const on = slide?.onstage ?? [];
		const off = characters.filter((c) => !on.includes(c.id));
		const stood = rows(on.length, PAD + stageHeight - BUTTONS);
		return new Map([
			...on.map((id, i) => /** @type {[string, { x: number, y: number, on: boolean }]} */ ([id, { ...stood[i], on: true }])),
			...off.map((c, i) => {
				const row = Math.floor(i / perRow);
				return /** @type {[string, { x: number, y: number, on: boolean }]} */ ([c.id, { x: 2 * PAD + (i % perRow) * (size + GAP), y: backTop + LABEL + row * (size + GAP), on: false }]);
			})
		]);
	});

	/** how wide the bubble's words make it: it fits them, up to a widest */
	let fitted = $state(0);

	/** the bubble: it rises from the chit of a speaker on stage, or the stage directions', and hangs below that of one offstage */
	const bubble = $derived.by(() => {
		if (!slide) return null;
		let widest = Math.max(0, Math.min(448, width - 4 * PAD));
		if (!slide.speaker) {
			// beside those on stage where there is room, so that it covers none of them
			const clear = Math.min(...slide.onstage.map((id) => places.get(id)?.x ?? width)) - GAP - 2 * PAD;
			widest = Math.min(widest, Math.max(200, clear));
		}
		const wide = Math.min(fitted || widest, widest);
		const fit = `width: max-content; max-width: ${widest}px`;
		if (!slide.speaker) {
			return { style: `left: ${2 * PAD}px; bottom: ${height - sdTop + GAP}px; ${fit}; max-height: ${Math.max(80, sdTop - GAP - PAD - LABEL)}px`, tail: size / 2, above: true };
		}
		const place = places.get(slide.speaker);
		if (!place) return null;
		const centre = place.x + size / 2;
		const left = Math.min(Math.max(2 * PAD, centre - wide / 2), Math.max(2 * PAD, width - 2 * PAD - wide));
		const tail = Math.min(Math.max(14, centre - left), wide - 14);
		if (!place.on) {
			const top = place.y + size + GAP;
			return { style: `left: ${left}px; top: ${top}px; ${fit}; max-height: ${Math.max(80, height - PAD - top)}px`, tail, above: false };
		}
		return { style: `left: ${left}px; bottom: ${height - place.y + GAP}px; ${fit}; max-height: ${Math.max(80, place.y - GAP - PAD - LABEL)}px`, tail, above: true };
	});

	/** a speaker's colour, for the border of their bubble (grey for the stage directions) */
	const paint = (/** @type {string | null} */ id) => (id ? looks.get(id) : undefined) ?? { background: 'var(--color-grey3)', ink: 'var(--color-on-hue)' };
</script>

<svelte:window {onkeydown} />

<div class="relative h-full min-h-80 overflow-hidden" role="region" aria-label="Stage" bind:clientWidth={width} bind:clientHeight={height}>
	{#if !slide}
		<p class="p-8 text-center text-grey3" role="status">There is nothing to play.</p>
	{:else if width && height}
		<div class="absolute rounded-xl border-2 border-taupe3" style="left: {PAD}px; top: {PAD}px; right: {PAD}px; height: {stageHeight}px">
			<div class="flex justify-between gap-2 px-3 pt-1 text-xs font-semibold text-grey3"><span>Stage</span><span class="truncate">{slide.scene}</span></div>
		</div>
		<div class="absolute rounded-xl border-2 border-dashed border-taupe3" style="left: {PAD}px; top: {backTop}px; right: {PAD}px; height: {backHeight}px">
			<div class="px-3 pt-1 text-xs font-semibold text-grey3">Backstage</div>
		</div>

		<div use:tip={'Stage Directions'} data-tip-place="below" role="img" aria-label="Stage Directions" class="absolute flex items-center justify-center rounded-full text-sm font-bold {slide.speaker ? 'opacity-40' : ''}" style="left: {2 * PAD}px; top: {sdTop}px; width: {size}px; height: {size}px; background: var(--color-grey3); color: var(--color-on-hue)">SD</div>

		{#each characters as c (c.id)}
			{@const place = places.get(c.id)}
			{@const look = looks.get(c.id)}
			{#if place && look}
				<div use:tip={c.name} data-tip-place="below" role="img" aria-label="{c.name}, {place.on ? 'on stage' : 'offstage'}" class="absolute top-0 left-0 flex rounded-full transition-[translate,opacity,box-shadow] duration-700 ease-in-out motion-reduce:transition-none {place.on || slide.speaker === c.id ? '' : 'opacity-50'} {slide.speaker === c.id ? 'z-10 ring-4 ring-taupe3' : ''}" style="translate: {place.x}px {place.y}px"><CharacterChit {look} {size} /></div>
			{/if}
		{/each}

		{#if bubble}
			{#key slide.id}
				<div bind:offsetWidth={fitted} class="bubble absolute z-20 flex flex-col {bubble.above ? '' : 'below'}" style="{bubble.style}; --hue: {paint(slide.speaker).background}; --tail: {bubble.tail}px" aria-live="polite">
					<div class="overflow-auto rounded-2xl border-4 border-(--hue) bg-taupe1 px-4 py-3 leading-snug text-dark">
						<div class="mb-1 text-xs font-bold">{slide.speaker ? names.get(slide.speaker) : 'Stage Directions'}{slide.offstage ? ' (from offstage)' : ''}</div>
						<!-- (.md keeps the line breaks: a speech in verse) -->
						<div class="md">{@html renderMarkdown(slide.line, definitions, slide.id)}</div>
					</div>
				</div>
			{/key}
		{/if}

		<div class="absolute z-30 flex items-center gap-1" style="right: {2 * PAD}px; top: {PAD + stageHeight - BUTTONS + 4}px">
			<span class="mr-1 text-xs text-grey3" role="status">{index + 1} / {slides.length}</span>
			<IconButton icon={ArrowLeft} label="Previous" place="below" class="raised shadow-sm" disabled={index === 0} onclick={() => step(-1)} />
			<IconButton icon={ArrowRight} label="Next" place="below" class="raised shadow-sm" disabled={index === slides.length - 1} onclick={() => step(1)} />
		</div>
	{/if}
</div>

<style>
	/* the tail: a triangle of the speaker's colour, and over it one of the page's, set back so that only an edge of the colour shows */
	.bubble::before,
	.bubble::after {
		content: '';
		position: absolute;
		left: calc(var(--tail) - 10px);
		top: 100%;
		border: 10px solid transparent;
		border-top-color: var(--hue);
	}
	.bubble::after {
		top: calc(100% - 6px);
		border-top-color: var(--color-taupe1);
	}
	.bubble.below::before,
	.bubble.below::after {
		top: auto;
		bottom: 100%;
		border-top-color: transparent;
		border-bottom-color: var(--hue);
	}
	.bubble.below::after {
		bottom: calc(100% - 6px);
		border-bottom-color: var(--color-taupe1);
	}
</style>
