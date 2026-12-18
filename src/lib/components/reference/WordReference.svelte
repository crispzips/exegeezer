<!--
    Thesaurus and dictionary submodes, while writing or commenting (while reading, hovering a rare word shows them: see WeirdReference): a click on any word of the text shows its synonyms, or its definition, or both when both
    are on, in a card beside it. A click elsewhere, a scroll or Escape puts the card away. Where the click turns the text into an editor (writing mode),
    the word is handed to the editor instead (see writingReference.js), which can put a synonym in its place.
-->
<script>
    import { onMount } from 'svelte';
    import { BLOCKS, readBlock } from '#lib/utilities/blockText.js';
    import { definitionOf, synonymsOf } from '#lib/utilities/lookUp.js';
    import { wordAt } from '#lib/utilities/words.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle, kinds: ('thesaurus' | 'dictionary')[], hint?: boolean }} */
    let { monocle, kinds, hint = false } = $props();
    const thesaurus = $derived(kinds.includes('thesaurus'));
    const dictionary = $derived(kinds.includes('dictionary'));

    /** @type {{ word: string, x: number, y: number, below: boolean, asking: boolean, words: string[], entry: import('#lib/utilities/lookUp.js').Definition | null } | null} */
    let card = $state(null);
    /** counts the clicks, so that a late answer for an earlier word is dropped */
    let turn = 0;

    function close() {
        turn++;
        card = null;
    }

    /** the word under a point of the text, and where it is @param {Element} target @param {number} x @param {number} y */
    function wordUnder(target, x, y) {
        let block = target.closest(BLOCKS);
        // (the outermost, so that a word is not cut by what is inside its passage)
        block = block?.parentElement?.closest('.md') ?? block;
        if (!block) return null;
        const position = document.caretPositionFromPoint?.(x, y);
        const fallback = position ? null : document.caretRangeFromPoint?.(x, y);
        const node = position?.offsetNode ?? fallback?.startContainer;
        if (!node) return null;
        const { text, range, at } = readBlock(block);
        const here = at(node, position?.offset ?? fallback?.startOffset ?? 0);
        if (here < 0) return null;
        // the caret lands on the nearer side of a letter: try the letter after it, then the one before
        for (const i of [here, here - 1]) {
            const found = wordAt(text, i);
            const rect = found && [...range(found.start, found.end).getClientRects()].find((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
            if (found && rect) return { word: found.word, rect };
        }
        return null;
    }

    /** @param {MouseEvent} e */
    async function click(e) {
        const target = e.target instanceof Element ? e.target : null;
        if (target?.closest('[data-term-card]')) return;
        close();
        if (!target || !monocle.edits.mainPane?.contains(target) || target.closest('a, button, input, textarea, select, [contenteditable]')) return;
        if (e.shiftKey || e.metaKey || e.ctrlKey || e.detail > 1 || getSelection()?.type === 'Range') return;
        const hit = wordUnder(target, e.clientX, e.clientY);
        if (!hit) return;
        const mine = turn;
        const { word, rect } = hit;
        // (once the click has done what else it does)
        await new Promise((done) => setTimeout(done));
        if (mine !== turn) return;
        const editor = document.activeElement;
        if (editor instanceof HTMLElement && editor.isContentEditable && editor.closest('[data-para], [data-node]')) {
            editor.dispatchEvent(new CustomEvent('wordlookup', { detail: { word } }));
            return;
        }
        const below = rect.top < window.innerHeight / 2;
        card = { word, x: rect.left + rect.width / 2, y: below ? rect.bottom : rect.top, below, asking: true, words: [], entry: null };
        const [words, entry] = await Promise.all([thesaurus ? synonymsOf(word).catch(() => []) : [], dictionary ? definitionOf(word).catch(() => null) : null]);
        if (mine !== turn || !card) return;
        card.words = words;
        card.entry = entry;
        card.asking = false;
    }

    onMount(() => {
        /** @param {KeyboardEvent} e */
        const key = (e) => e.key === 'Escape' && close();
        /** @param {Event} e */
        const scrolled = (e) => {
            if (!(e.target instanceof Element && e.target.closest('[data-term-card]'))) close();
        };
        window.addEventListener('click', click, true);
        window.addEventListener('keydown', key);
        window.addEventListener('scroll', scrolled, true);
        return () => {
            turn++;
            window.removeEventListener('click', click, true);
            window.removeEventListener('keydown', key);
            window.removeEventListener('scroll', scrolled, true);
        };
    });
</script>

{#if hint}<p role="status">Click a word to see {thesaurus && dictionary ? 'what it means and others like it' : thesaurus ? 'others like it' : 'what it means'}.</p>{/if}

{#if card}
    <div
        data-term-card
        data-word-popup
        role="tooltip"
        class="fixed z-[60] w-80 overflow-y-auto rounded-2xl border border-taupe3 bg-taupe1 p-4 text-sm text-taupe5 shadow-lg"
        style="max-height: {(card.below ? window.innerHeight - card.y : card.y) - 12}px; left: clamp(8px, calc({card.x}px - 10rem), calc(100vw - 20.5rem)); {card.below ? `top: ${card.y + 4}px` : `bottom: ${window.innerHeight - card.y + 4}px`}"
    >
        <p class="mb-1 font-bold">{card.entry?.word ?? card.word}</p>
        {#if card.asking}
            <p class="text-grey3">Looking it up…</p>
        {:else}
            {#if dictionary}
                {#each card.entry?.senses ?? [] as [pos, gloss] (gloss)}
                    <p class="mt-1"><span class="text-grey3">{pos}</span> {gloss}</p>
                {:else}
                    <p class="text-grey3">No definition found.</p>
                {/each}
            {/if}
            {#if thesaurus}
                {#if dictionary}<p class="mt-3 mb-1 font-bold">Others like it</p>{/if}
                {#each card.words as word (word)}
                    <p>{word}</p>
                {:else}
                    <p class="text-grey3">No synonyms found.</p>
                {/each}
            {/if}
        {/if}
    </div>
{/if}
