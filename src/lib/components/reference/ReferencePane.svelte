<!-- Reference mode's pane, under the text: routes to the chosen submode's pane -->
<script>
    import ArchaicReference from './ArchaicReference.svelte';
    import ThesaurusReference from './ThesaurusReference.svelte';
    import WikipediaReference from './WikipediaReference.svelte';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    const sub = $derived(monocle.settings.referenceMode);
</script>

<section aria-label="Reference" class="shrink-0 border-t border-taupe3 bg-taupe1 px-4 py-3 text-sm text-grey3">
    {#if sub === 'wikipedia'}
        <WikipediaReference {monocle} />
    {:else if sub === 'archaic'}
        <ArchaicReference {monocle} />
    {:else}
        <ThesaurusReference {monocle} />
    {/if}
</section>
