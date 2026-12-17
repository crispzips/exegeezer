<!-- Reading mode's reference submode, when one is on: it works on the text above, and says here how it is getting on -->
<script>
    import ArchaicReference from './ArchaicReference.svelte';
    import GlossaryReference from './GlossaryReference.svelte';
    import WikipediaReference from './WikipediaReference.svelte';
    import WordReference from './WordReference.svelte';
    import { reference } from '#lib/reference.svelte.js';
    import { REFERENCE } from './submodes.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    const sub = $derived(reference.sub);
</script>

{#if sub}
    <section aria-label="Reference" class="max-h-48 shrink-0 overflow-y-auto border-t border-taupe3 px-6 py-3 text-sm text-grey3" data-help-for="reference reference-{sub}">
        <p class="mb-1 font-bold">{REFERENCE[sub].name}</p>
        {#key sub}
            {#if sub === 'wikipedia'}
                <WikipediaReference {monocle} />
            {:else if sub === 'archaic'}
                <ArchaicReference {monocle} />
            {:else if sub === 'glossary'}
                <GlossaryReference {monocle} />
            {:else}
                <WordReference {monocle} kind={sub} hint />
            {/if}
        {/key}
    </section>
{/if}
