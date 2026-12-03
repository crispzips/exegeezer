<!-- Beading: Seed a beadwork (then its tessellation, which it keeps) or load one of your own. -->
<!-- Nothing is loaded: a tree of round buttons to begin. Each choice opens the next layer beneath it (the layers stay, with the choices made in violet) until a modal has to open, which appears over the tree.
     Layer 1: Seed a text, Load a text. Seed a text leads to a fresh text (then its first heading level) or seeding from an existing text (then where it comes from); Load a text leads to your own texts or other exegeezers' texts. -->
<script>
    import { ArrowOutDownCircleHalf, Swatch, Sapling, Mesh, GlobeAlt2, Clipboard, ClipboardPlus } from '@boxicons/svelte';
    import UploadButton from '#lib/components/UploadButton.svelte';
    import SourceButton from '#lib/components/SourceButton.svelte';
    import TessellationIcon from '#lib/components/icons/TessellationIcon.svelte';
    import { TESSELLATIONS } from '#lib/tiling.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    const { doc, settings, seeding, load, rally } = $derived(monocle);
</script>

<div class="pointer-events-none absolute inset-x-0 top-0 bottom-0 z-10 flex items-start justify-center overflow-y-auto pt-[12%]">
    {#if settings.beading}
        <div class="pointer-events-auto flex flex-col items-center gap-14">
            <div class="pop-in flex items-center gap-6">
                <SourceButton name="Seed a beadwork" active={seeding.root === 'seed'} onclick={() => seeding.chooseRoot('seed')}><Sapling width={36} height={36} /></SourceButton>
                <SourceButton name="Load a beadwork" active={seeding.root === 'load'} onclick={() => seeding.chooseRoot('load')}><ArrowOutDownCircleHalf width={36} height={36} /></SourceButton>
            </div>
            {#if seeding.root === 'seed'}
                <div class="pop-in flex items-center gap-6">
                    {#each TESSELLATIONS as shape (shape)}
                        <SourceButton name="{shape[0].toUpperCase()}{shape.slice(1)}" onclick={() => seeding.seedBeadwork(shape)}><TessellationIcon tessellation={shape} width={36} height={36} /></SourceButton>
                    {/each}
                </div>
            {:else if seeding.root === 'load'}
                <div class="pop-in flex items-center gap-6">
                    <SourceButton name="From Your Texts" active={seeding.source === 'own'} onclick={() => seeding.openPicker('own', false)}><Swatch width={36} height={36} /></SourceButton>
                </div>
            {/if}
        </div>
    {:else if doc.id && settings.view !== 'rally'}
        <!-- a blank text is open (wiped clean): it begins with a section at a heading level, a paragraph, or a loaded text -->
        <div class="pointer-events-auto flex items-center gap-5">
            {#each seeding.levels as n (n)}
                <SourceButton name="Heading {n}" onclick={() => seeding.seedText(n)}><span class="flex h-10 w-10 items-center justify-center text-3xl leading-none font-semibold" style="font-family: Georgia, serif">{'#'.repeat(n)}</span></SourceButton>
            {/each}
            <SourceButton name="Paragraph" onclick={seeding.seedParagraph}><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="36" height="36" fill="currentColor"><path d="M4 10c0 3.31 2.69 6 6 6h2v4h2V6h2v14h2V6h3V4H10c-3.31 0-6 2.69-6 6m8 4h-2c-2.21 0-4-1.79-4-4s1.79-4 4-4h2z" /></svg></SourceButton>
            <SourceButton name="Load text" onclick={load.open}><ArrowOutDownCircleHalf width={36} height={36} /></SourceButton>
        </div>
    {:else}
        <div class="pointer-events-auto flex flex-col items-center gap-14">
            <div class="pop-in flex items-center gap-6">
                <SourceButton name="Seed a text or commentary" active={seeding.root === 'seed'} onclick={() => (settings.view === 'rally' ? (rally.setupOpen = true) : seeding.chooseRoot('seed'))}><Sapling width={36} height={36} /></SourceButton>
                <SourceButton name="Load a text" active={seeding.root === 'load'} onclick={() => seeding.chooseRoot('load')}><ArrowOutDownCircleHalf width={36} height={36} /></SourceButton>
            </div>

            {#if seeding.root === 'seed'}
                <div class="pop-in flex items-center gap-6">
                    <SourceButton name="A fresh text" active={seeding.step === 'level'} onclick={() => seeding.chooseKind('level')}><Clipboard width={36} height={36} /></SourceButton>
                    <SourceButton name="Seed from an existing text" active={seeding.step === 'existing'} onclick={() => seeding.chooseKind('existing')}><ClipboardPlus width={36} height={36} /></SourceButton>
                </div>
                {#if seeding.step === 'level'}
                    <div class="pop-in flex items-center gap-6">
                        {#each seeding.levels as n (n)}
                            <SourceButton name="Heading {n}" onclick={() => seeding.seedText(n)}><span class="flex h-9 w-9 items-center justify-center text-3xl leading-none font-semibold" style="font-family: Georgia, serif">{'#'.repeat(n)}</span></SourceButton>
                        {/each}
                    </div>
                {:else if seeding.step === 'existing'}
                    <div class="pop-in flex items-center gap-6">
                        <UploadButton bind:uploadedfiles={load.uploadedfiles} onclick={seeding.pickComputer} oncancel={() => (seeding.source = '')} onloaded={load.onFileLoaded} active={seeding.source === 'computer'} />
                        <SourceButton name="From Your Texts" active={seeding.source === 'own'} onclick={() => seeding.openPicker('own', true)}><Swatch width={36} height={36} /></SourceButton>
                        <SourceButton name="From Open Libraries" active={seeding.source === 'web'} onclick={() => seeding.openPicker('web', true)}><GlobeAlt2 width={36} height={36} /></SourceButton>
                        <SourceButton name="From Other Exegeezers"><Mesh width={36} height={36} /></SourceButton>
                    </div>
                {/if}
            {:else if seeding.root === 'load'}
                <!-- with no text open, only your own texts and other exegeezers' texts: a computer file or the web comes in as content for a text that exists -->
                <div class="pop-in flex items-center gap-6">
                    <SourceButton name="From Your Texts" active={seeding.source === 'own'} onclick={() => seeding.openPicker('own', false)}><Swatch width={36} height={36} /></SourceButton>
                    <SourceButton name="From Other Exegeezers"><Mesh width={36} height={36} /></SourceButton>
                </div>
            {/if}
        </div>
    {/if}
</div>
