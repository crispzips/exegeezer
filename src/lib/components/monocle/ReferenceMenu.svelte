<!-- Reference mode's submenu, under the mode button: one button per submode (thesaurus, Wikipedia, archaic words); the chosen one's pane shows under the text -->
<script>
    import { tip } from '#lib/utilities/menuTip.svelte.js';
    import { REFERENCE_MODES } from '#lib/monocle/settings.svelte.js';
    import { REFERENCE } from '#lib/components/reference/submodes.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    const { settings } = $derived(monocle);
</script>

<div class="submenu flex w-full flex-col items-center gap-1 py-1">
    {#each REFERENCE_MODES as sub (sub)}
        {@const { Icon, name } = REFERENCE[sub]}
        <button
            data-help-for="mode-reference reference-{sub}"
            onclick={() => (settings.referenceMode = sub)}
            data-toggle
            aria-label={name}
            aria-pressed={settings.referenceMode === sub}
            use:tip={name}
            class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {settings.referenceMode === sub ? 'bg-taupe3' : ''}"><Icon /></button>
    {/each}
</div>
