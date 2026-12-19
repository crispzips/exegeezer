<!-- Reference mode's pane under the text, when a submode that works on the text on view is on: it says here how it is getting on. The thesaurus and dictionary have only a card for a word clicked (and while writing or commenting, no pane). -->
<script>
    import GlossaryReference from './GlossaryReference.svelte';
    import TermCard from './TermCard.svelte';
    import WeirdReference from './WeirdReference.svelte';
    import WikipediaReference from './WikipediaReference.svelte';
    import WordReference from './WordReference.svelte';
    import { active, reference } from '#lib/reference.svelte.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    const reading = $derived(monocle.settings.mode === 'reading');
    const subs = $derived(active(monocle.settings.mode));
    /** the submodes that mark words of the text */
    const marking = $derived(subs.filter((s) => s === 'wikipedia' || s === 'glossary'));
    /** @type {('thesaurus' | 'dictionary')[]} */
    const words = $derived(subs.flatMap((s) => (s === 'thesaurus' || s === 'dictionary' ? [s] : [])));
</script>

{#if reading ? reference.on : marking.length}
    <section aria-label="Reference" class="max-h-48 shrink-0 overflow-y-auto border-t border-taupe3 px-6 py-3 text-sm text-grey3" data-help-for="reference {subs.map((s) => `reference-${s}`).join(' ')}">
        <p class="mb-1 font-bold">Reference</p>
        {#if reading}
            <WeirdReference {monocle} kinds={words} />
        {/if}
        {#each marking as sub (sub)}
            {#if sub === 'wikipedia'}
                <WikipediaReference {monocle} />
            {:else}
                <GlossaryReference {monocle} />
            {/if}
        {/each}
    </section>
{:else if words.length && !reading}
    <!-- writing and commenting: no pane, only the card for a word clicked -->
    {#key words.join()}<WordReference {monocle} kinds={words} />{/key}
{/if}

<TermCard />
