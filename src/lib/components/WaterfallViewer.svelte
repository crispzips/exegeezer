<!-- Waterfall: the text's paragraphs as bubbles, each bordered in its speaker's colour and flowing down that speaker's own column.
     By default the bubbles go down in the text's sequence, one at a time (each at its own height, so the eye follows the talk
     from column to column), each overlapping the one before it a little; compact, every column packs its bubbles together, upward,
     with only a little space between them. -->
<script>
	import { definitionsOf, renderMarkdown } from '#lib/utilities/renderMarkdown.js';
	import CharacterChit from '#lib/components/CharacterChit.svelte';
	import { characterLooks } from '#lib/utilities/characterLooks.js';

	/**
	 * @type {{
	 *   paragraphs: { id: string, text: string, level?: number, characterId?: string }[],
	 *   characters: { id: string, name: string, speeches: number, image?: string | null, color?: string | null, initials?: string | null }[],
	 *   only?: string[],
	 *   compact?: boolean,
	 *   sort?: 'appearance' | 'prominence',
	 *   onfocusitem?: (id: string) => void
	 * }}
	 * `paragraphs` are the text as it is read (headers and paragraphs); a paragraph with no `characterId` (a stage direction, say) goes in a column of its own, the first, which shows only when there is one; the speakers follow in the order of `sort` (by default, the order they first speak).
	 */
	let { paragraphs, characters, only = [], compact = false, sort = 'appearance', onfocusitem } = $props();

	/** each character's colour, initials and picture: the same in every order and the same as in the characters window */
	const looks = $derived(characterLooks(characters));
	const PLAIN = { background: 'var(--color-grey3)', ink: 'var(--color-on-hue)' };
	const NONE = 'none';

	/** the speakers in the order of the `sort`: as they first speak (the talk begins at the left and flows down and across), or the most prominent (most paragraphs) first */
	const ranked = $derived.by(() => {
		const first = new Map();
		paragraphs.forEach((p, i) => p.characterId && !first.has(p.characterId) && first.set(p.characterId, i));
		const appears = (/** @type {{ id: string }} */ c) => first.get(c.id) ?? Infinity;
		return [...characters].sort(sort === 'prominence' ? (a, b) => b.speeches - a.speeches || appears(a) - appears(b) : (a, b) => appears(a) - appears(b) || b.speeches - a.speeches);
	});
	const unvoiced = $derived(paragraphs.some((p) => !(p.level && p.level > 0) && !p.characterId));
	/** the columns: first the paragraphs with no speaker (stage directions, the cast list), which show only when there are some, then each speaker */
	const columns = $derived([...(unvoiced ? [{ id: NONE, name: 'No speaker', look: undefined }] : []), ...ranked.filter((c) => !only.length || only.includes(c.id)).map((c) => ({ id: c.id, name: c.name, look: looks.get(c.id) }))]);
	const columnOf = $derived(new Map(columns.map((c, i) => [c.id, i])));
	const paintOf = $derived(new Map(columns.map((c) => [c.id, c.look ?? PLAIN])));
	const definitions = $derived(definitionsOf(paragraphs));

	/** a bubble for each paragraph; a header is a band across the columns (left out when compact, as the columns no longer line up) */
	const bubbles = $derived(
		paragraphs
			.map((p, i) => {
				const header = (p.level ?? 0) > 0;
				const who = p.characterId && columnOf.has(p.characterId) ? p.characterId : NONE;
				// the speaker's name leads the paragraph in bold: the column says it already
				const said = p.characterId ? p.text.replace(/^\*\*[^*]+\*\*\s*/, '') : p.text;
				return { id: p.id, header, who, column: columnOf.get(who) ?? 0, row: i, text: header ? p.text.replace(/^#{1,6}\s*/, '') : said };
			})
			.filter((b) => !(compact && b.header))
			// in sequence (not compact), a bubble overlaps the one before it a little when that one is in another column (in the same column it would cover it), and is spaced from it otherwise
			.map((b, i, all) => ({ ...b, overlap: !compact && !b.header && i > 0 && !all[i - 1].header && all[i - 1].column !== b.column }))
	);
	const OVERLAP = '-0.75rem';
	const APART = '0.5rem';
</script>

<div class="h-full overflow-auto p-4" role="region" aria-label="Waterfall of the text's speakers">
	<div class="grid min-w-max items-start gap-x-3" style="grid-template-columns: repeat({columns.length}, minmax(13rem, 18rem))">
		{#each columns as col, i (col.id)}
			<h2 class="sticky top-0 z-10 flex items-center justify-center gap-1.5 rounded-full px-3 py-1 text-center text-sm font-semibold" style="grid-column: {i + 1}; grid-row: 1; background: {(col.look ?? PLAIN).background}; color: {(col.look ?? PLAIN).ink}">{#if col.look}<CharacterChit look={col.look} size={22} />{/if}{col.name}</h2>
		{/each}
		{#if compact}
			{#each columns as col, i (col.id)}
				<div class="flex flex-col gap-1" style="grid-column: {i + 1}; grid-row: 2">
					{#each bubbles.filter((b) => b.who === col.id) as b (b.id)}
						{@render bubble(b, col.look ?? PLAIN)}
					{/each}
				</div>
			{/each}
		{:else}
			{#each bubbles as b (b.id)}
				{#if b.header}
					<h3 class="mt-3 border-b border-taupe3 pb-1 text-base font-semibold text-dark" style="grid-column: 1 / -1; grid-row: {b.row + 2}">{b.text}</h3>
				{:else}
					<div style="grid-column: {b.column + 1}; grid-row: {b.row + 2}; margin-top: {b.overlap ? OVERLAP : APART}">{@render bubble(b, paintOf.get(b.who) ?? PLAIN)}</div>
				{/if}
			{/each}
		{/if}
	</div>
</div>

{#snippet bubble(/** @type {{ id: string, text: string }} */ b, /** @type {{ background: string }} */ paint)}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div onclick={() => onfocusitem?.(b.id)} class="md rounded-2xl border-4 bg-taupe1 px-3 py-2 text-sm leading-snug text-dark" style="border-color: {paint.background}">
		{@html renderMarkdown(b.text, definitions, b.id)}
	</div>
{/snippet}
