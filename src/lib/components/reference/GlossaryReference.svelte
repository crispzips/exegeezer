<!--
    Reading mode, Glossary submode: the words of the text on view that are headwords in the old Shakespeare, Bible and Trench glossaries are
    underlined, and hovering one shows which of them list it. Kept apart from the Archaic words submode.
-->
<script>
    import TermMarks from './TermMarks.svelte';
    import { candidates } from '#lib/utilities/archaicTerms.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();

    /** @typedef {{ word: string, books: string[] }} Entry */
    /** what the lookups have found, by headword */
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a cache: nothing shows from it directly
    const entries = /** @type {Map<string, Entry>} */ (new Map());

    /** @param {import('#lib/utilities/wikiTerms.js').Candidate[]} terms */
    async function ask(terms) {
        const body = JSON.stringify({ terms: terms.map((t) => t.term) });
        const res = await fetch('/api/glossary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
        if (!res.ok) throw new Error();
        const data = await res.json();
        const keys = /** @type {Record<string, string | null>} */ ({});
        for (const { term } of terms) {
            const entry = /** @type {Entry | undefined} */ (data.found[term]);
            if (entry) entries.set(entry.word, entry);
            keys[term] = entry?.word ?? null;
        }
        return { keys };
    }
</script>

<TermMarks {monocle} highlight="glossary" find={candidates} {ask} most={2000} order={2} open={async (word) => entries.get(word)} done="Hover an underlined word to see which glossaries list it.">
    {#snippet children(/** @type {Entry} */ entry)}
        <p class="mb-1 font-bold">{entry.word}</p>
        <p class="text-grey3">Listed in:</p>
        {#each entry.books as book (book)}
            <p class="mt-1">{book}</p>
        {/each}
    {/snippet}
</TermMarks>
