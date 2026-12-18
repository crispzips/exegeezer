<!--
    Reading mode, in Reference mode, always: the words of the text on view that are rare in English, by how often they are used, are underlined
    with waves (the slider in the menu sets how rare a word must be). Hovering one shows its place in the list of common words and, if they
    are on, what the dictionary and thesaurus say of it.
-->
<script>
    import TermMarks from './TermMarks.svelte';
    import { candidates } from '#lib/utilities/archaicTerms.js';
    import { isWeird, parseKey } from '#lib/utilities/weirdness.js';
    import { reference } from '#lib/reference.svelte.js';
    import { definitionOf, synonymsOf } from '#lib/utilities/lookUp.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle, kinds: ('thesaurus' | 'dictionary')[] }} */
    let { monocle, kinds } = $props();

    /** single words only, and not names (a capital in the middle of a sentence) @param {string} text */
    const find = (text) => candidates(text).filter((c) => /^\p{Ll}[\p{L}\p{M}]{2,}$/u.test(c.term));

    /** @param {import('#lib/utilities/wikiTerms.js').Candidate[]} terms */
    async function ask(terms) {
        const body = JSON.stringify({ terms: terms.map((t) => t.term) });
        const res = await fetch('/api/weird', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
        if (!res.ok) throw new Error();
        const data = await res.json();
        const keys = /** @type {Record<string, string | null>} */ ({});
        for (const { term } of terms) keys[term] = data.found[term] ?? null;
        return { keys };
    }

    /** what the card of a word has: its place, and the definition and synonyms when those are on @param {string} key */
    async function open(key) {
        const { rank, word } = parseKey(key);
        const [entry, words] = await Promise.all([kinds.includes('dictionary') ? definitionOf(word).catch(() => null) : null, kinds.includes('thesaurus') ? synonymsOf(word).catch(() => []) : []]);
        return { rank, word, entry, words };
    }

    const weirdness = $derived(reference.weirdness);
    /** a new function whenever the slider moves, so that the marks are drawn again */
    const show = $derived.by(() => {
        const at = weirdness;
        return (/** @type {string} */ key) => isWeird(key, at);
    });
</script>

{#snippet card(/** @type {{ rank: number, word: string, entry: import('#lib/utilities/lookUp.js').Definition | null, words: string[] }} */ entry)}
    <p class="mb-1 font-bold">{entry.word}</p>
    <p class="text-grey3">{entry.rank ? `The ${entry.rank.toLocaleString()}th commonest word of English.` : 'Not among the 100,000 commonest words of English.'}</p>
    {#if kinds.includes('dictionary')}
        {#each entry.entry?.senses ?? [] as [pos, gloss] (gloss)}
            <p class="mt-1"><span class="text-grey3">{pos}</span> {gloss}</p>
        {/each}
    {/if}
    {#if kinds.includes('thesaurus') && entry.words.length}
        <p class="mt-3 mb-1 font-bold">Others like it</p>
        {#each entry.words as word (word)}
            <p>{word}</p>
        {/each}
    {/if}
{/snippet}

<TermMarks {monocle} highlight="weird" {find} {ask} {show} most={2000} order={1} {open} done="Hover a wavy underlined word to look it up." children={card} />
