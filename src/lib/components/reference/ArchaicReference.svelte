<!--
    Reference mode, Archaic words submode: the words and phrases of the text on view that Wiktionary calls archaic or obsolete in every
    sense are underlined, and hovering one shows what it meant.
-->
<script>
    import TermMarks from './TermMarks.svelte';
    import { candidates } from '#lib/utilities/archaicTerms.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();

    /** @typedef {{ word: string, senses: [pos: string, label: string, gloss: string][] }} Entry */
    /** what the lookups have found, by headword */
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a cache: nothing shows from it directly
    const entries = /** @type {Map<string, Entry>} */ (new Map());

    /** @param {import('#lib/utilities/wikiTerms.js').Candidate[]} terms */
    async function ask(terms) {
        const body = JSON.stringify({ terms: terms.map((t) => t.term) });
        const res = await fetch('/api/archaic', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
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

<TermMarks {monocle} highlight="archaic" find={candidates} {ask} most={2000} open={async (word) => entries.get(word)} done="Hover an underlined word to see what it meant.">
    {#snippet children(/** @type {Entry} */ entry)}
        <p class="mb-1 font-bold">{entry.word}</p>
        {#each entry.senses as [pos, label, gloss] (gloss)}
            <p class="mt-1"><span class="text-grey3">{pos.replace('_', ' ')}, {label}.</span> {gloss}</p>
        {/each}
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an outside address -->
        <p class="mt-2 text-xs text-grey3"><a href="https://en.wiktionary.org/wiki/{encodeURIComponent(entry.word.replaceAll(' ', '_'))}#English" target="_blank" rel="noopener noreferrer" class="underline">Wiktionary</a>, CC BY-SA</p>
    {/snippet}
</TermMarks>
