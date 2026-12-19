<!-- Reference mode, under the mode button: the Ash button turns it on and off, and while it is on a toggle for each submode the mode offers (see reference.svelte.js) -->
<script>
    import { tip } from '#lib/utilities/menuTip.svelte.js';
    import { isOn, reference, SUBMODES, toggleReference, toggleSubmode } from '#lib/reference.svelte.js';
    import { REFERENCE } from '#lib/components/reference/submodes.js';
    import { threshold } from '#lib/utilities/weirdness.js';
    import AshIcon from '#lib/components/icons/AshIcon.svelte';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    const { settings } = $derived(monocle);
</script>

<!-- closed, the Ash is a proud button; pressed, it opens a sunk gutter holding itself (pressed) and the submodes -->
<div class="{reference.on ? 'submenu' : ''} flex w-full flex-col items-center gap-1 py-1">
    <button
        data-help-for="reference"
        onclick={toggleReference}
        data-toggle
        aria-label="Reference"
        aria-pressed={reference.on}
        use:tip={'Reference'}
        class="inline-flex items-center justify-center rounded-md p-1 text-dark {reference.on ? 'bg-taupe3' : 'raised shadow-sm hover:bg-taupe2'}"><AshIcon /></button
    >
    {#if reference.on}
        {#each SUBMODES as sub (sub)}
            {@const { Icon, name } = REFERENCE[sub]}
            {@const on = isOn(settings.mode, sub)}
            <button
                data-help-for="reference reference-{sub}"
                onclick={() => toggleSubmode(settings.mode, sub)}
                data-toggle
                aria-label={name}
                aria-pressed={on}
                use:tip={name}
                class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {on ? 'bg-taupe3' : ''}"><Icon /></button
            >
        {/each}
        {#if settings.mode === 'reading'}
            <!-- how rare a word must be to be underlined, and so to be hovered for the dictionary and thesaurus: the words beyond this many of the commonest -->
            <label class="mt-1 flex shrink-0 flex-col items-center gap-1 text-dark" data-help-for="reference reference-weird" use:tip={'How rare a word must be to be underlined: past this many of the commonest words'}>
                <span class="text-[10px] leading-none" aria-live="polite">&lt;{threshold(reference.weirdness).toLocaleString()}</span>
                <input type="range" min="0" max="100" step="1" bind:value={reference.weirdness} aria-label="How rare a word must be" class="h-20 w-4 shrink-0 [direction:rtl] [writing-mode:vertical-lr]" />
            </label>
        {/if}
    {/if}
</div>
