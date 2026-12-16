<!-- Reference submodes, under the mode button: one toggle for each the mode offers (see reference.svelte.js) -->
<script>
    import { tip } from '#lib/utilities/menuTip.svelte.js';
    import { reference, submodesOf, toggleSubmode } from '#lib/reference.svelte.js';
    import { REFERENCE } from '#lib/components/reference/submodes.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    const { settings } = $derived(monocle);
</script>

<div class="submenu flex w-full flex-col items-center gap-1 py-1">
    {#each submodesOf(settings.mode) as sub (sub)}
        {@const { Icon, name } = REFERENCE[sub]}
        <button
            data-help-for="reference reference-{sub}"
            onclick={() => toggleSubmode(sub)}
            data-toggle
            aria-label={name}
            aria-pressed={reference.sub === sub}
            use:tip={name}
            class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {reference.sub === sub ? 'bg-taupe3' : ''}"><Icon /></button>
    {/each}
</div>
