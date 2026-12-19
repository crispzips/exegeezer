<!--
    Reading mode, Wikipedia submode: the nouns of the text on view that have a Wikipedia article are underlined, and hovering one
    shows the article's blurb and picture.
-->
<script>
    import TermMarks from './TermMarks.svelte';
    import { candidates } from '#lib/utilities/wikiTerms.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();

    /** @param {import('#lib/utilities/wikiTerms.js').Candidate[]} terms */
    async function ask(terms) {
        const body = JSON.stringify({ terms: terms.map(({ term, proper, det }) => ({ term, proper, det })) });
        const res = await fetch('/api/wikipedia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
        if (!res.ok) throw new Error();
        const data = await res.json();
        return { keys: data.titles, failed: data.failed };
    }

    /** @param {string} title */
    async function open(title) {
        const res = await fetch(`/api/wikipedia?title=${encodeURIComponent(title)}`);
        return res.ok ? res.json() : null;
    }
</script>

<TermMarks {monocle} highlight="wikipedia" find={candidates} {ask} most={100} order={0} {open} done="Hover an underlined word to read about it.">
    {#snippet children(/** @type {{ title: string, extract: string, image: string | null, url: string }} */ article)}
        {#if article.image}<img src={article.image} alt="" class="mb-3 max-h-36 w-full rounded-lg object-contain" />{/if}
        <p class="mb-1 font-bold">{article.title}</p>
        <p>{article.extract}</p>
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an outside address -->
        <p class="mt-2 text-xs text-grey3"><a href={article.url} target="_blank" rel="noopener noreferrer" class="underline">Wikipedia</a>, CC BY-SA</p>
    {/snippet}
</TermMarks>
