<!-- Raw view's two minimaps, side by side, as the linear view has: the regional one, a tiny copy of the whole source that the view's place is marked on (click or drag to scroll), and the global one, the sections and paragraphs as blips, the whole text at once (click one to go there, hover for its place in the text). -->
<script>
    import { tip } from '#lib/utilities/menuTip.svelte.js';
    import MinimapTooltip from '#lib/components/MinimapTooltip.svelte';
    import { RAW_COLOURS, RAW_FONT } from '#lib/utilities/rawTokens.js';

    /**
     * `blips` are placed as a percentage of the text's height, `y` being the px a click scrolls to.
     * @type {{
     *   tokens: import('#lib/utilities/rawTokens.js').Token[],
     *   scroll: { top: number, ch: number, sh: number, w: number },
     *   blips: { top: number, h: number, lane: number, minor: boolean, color: string | null, y: number, label: string, path: string[] }[],
     *   lanes: number,
     *   markerColor: string | null,
     *   scrollTo: (top: number) => void
     * }}
     */
    let { tokens, scroll, blips, lanes, markerColor, scrollTo } = $props();

    const LANE_W = 8;
    const LANE_GAP = 5;
    const BLIP_GAP = 3;
    const PAD = 4;
    const synW = $derived(PAD * 2 + lanes * LANE_W + (lanes - 1) * LANE_GAP);

    // ---- the regional minimap: the source at the page's own width, shrunk to the column's, so every line wraps as it does on the page
    /** @type {HTMLDivElement | undefined} */
    let miniEl = $state();
    let miniW = $state(96);
    /** how much smaller the copy is */
    const k = $derived(miniW / Math.max(scroll.w, 1));
    const mTop = $derived(scroll.top * k);
    const mH = $derived(scroll.ch * k);
    let dragging = false;
    // keep the marker centred in the column (the browser clamps the scroll at the ends, where it can't be)
    $effect(() => {
        if (miniEl) miniEl.scrollTop = mTop + mH / 2 - miniEl.clientHeight / 2;
    });
    /** @param {PointerEvent} e */
    function jump(e) {
        if (!miniEl) return;
        const y = e.clientY - miniEl.getBoundingClientRect().top + miniEl.scrollTop;
        scrollTo(y / k - scroll.ch / 2);
    }
    /** @param {PointerEvent & { currentTarget: HTMLElement }} e */
    function down(e) {
        dragging = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        jump(e);
    }

    // ---- the global minimap
    /** @type {HTMLDivElement | undefined} */
    let synEl = $state();
    /** @type {(typeof blips)[number] | null} */
    let hoverBlip = $state(null);
    let tipY = $state(0);
    /** @param {PointerEvent} e */
    function track(e) {
        if (synEl) tipY = e.clientY - synEl.getBoundingClientRect().top;
    }
    const tipLines = $derived(hoverBlip ? hoverBlip.path : []);
</script>

<div class="flex shrink-0 flex-col">
    <!-- jump to the top: a small caret spanning both columns -->
    <button type="button" aria-label="Jump to top" use:tip={'Jump to top'} onclick={() => scrollTo(0)} class="flex shrink-0 items-center justify-center border-l border-taupe2 bg-taupe1 text-taupe5 hover:bg-taupe2" style="height: 21px">
        <svg viewBox="0 0 20 20" fill="currentColor" style="height: 15px; width: 15px"><path d="M4 13l6-6 6 6-1.4 1.4L10 9.8l-4.6 4.6z" /></svg>
    </button>
    <div class="flex min-h-0 flex-1">
        <div
            bind:this={miniEl}
            bind:clientWidth={miniW}
            role="presentation"
            data-minimap="Regional Raw Minimap"
            aria-label="Regional Raw Minimap"
            onpointerdown={down}
            onpointermove={(e) => dragging && jump(e)}
            onpointerup={() => (dragging = false)}
            onpointercancel={() => (dragging = false)}
            class="w-24 shrink-0 cursor-pointer touch-none overflow-x-hidden overflow-y-auto border-l border-taupe2 bg-taupe1 select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
            <div class="relative overflow-hidden" style="height: {scroll.sh * k}px">
                <!-- the same markup as the page's, so the lines break in the same places -->
                <div aria-hidden="true" class="absolute top-0 left-0 origin-top-left px-6 py-4" style="width: {scroll.w}px; transform: scale({k})">
                    <div class="mx-auto max-w-4xl">
                        <pre class="{RAW_FONT} text-dark">{#each tokens as [text, kind], i (i)}<span class={RAW_COLOURS[kind]}>{text}</span>{/each}</pre>
                    </div>
                </div>
                <!-- what the page shows now -->
                <div
                    class="pointer-events-none absolute inset-x-0 border-y"
                    style="--c: {markerColor ?? 'var(--color-taupe2)'}; --edge: {markerColor ? 100 : 50}%; --fill: {markerColor ? 20 : 50}%; border-color: color-mix(in srgb, var(--c) var(--edge), transparent); background-color: color-mix(in srgb, var(--c) var(--fill), transparent); top: {mTop}px; height: {mH}px"
                ></div>
            </div>
        </div>

        <div class="flex shrink-0 flex-col border-l border-taupe2 bg-taupe1" style="width: {synW}px">
            <div bind:this={synEl} role="presentation" data-synopsis data-minimap="Global Raw Minimap" aria-label="Global Raw Minimap" onpointermove={track} class="relative min-h-0 w-full flex-1 select-none">
                {#each blips as blip, i (i)}
                    <button
                        type="button"
                        aria-label="Go to {blip.label}"
                        onclick={() => scrollTo(Math.max(0, blip.y - 16))}
                        onpointerenter={() => (hoverBlip = blip)}
                        onpointerleave={() => (hoverBlip = null)}
                        class="absolute cursor-pointer rounded-[1px] {blip.color ? '' : blip.minor ? 'bg-gray-200' : 'bg-gray-500'}"
                        style="{blip.color ? `background-color: ${blip.color}; ` : ''}left: {PAD + blip.lane * (LANE_W + LANE_GAP)}px; width: {LANE_W}px; top: {blip.top}%; height: max(calc({blip.h}% - {BLIP_GAP}px), 1px)"
                    ></button>
                {/each}
                <div class="pointer-events-none absolute inset-x-0 border-y border-accent bg-accent/20" style="top: {(scroll.top / scroll.sh) * 100}%; height: {(scroll.ch / scroll.sh) * 100}%"></div>
                {#if tipLines.length > 0}
                    {@const half = tipLines.length * 11 + 6}
                    <div role="tooltip" class="pointer-events-none absolute right-full z-30 mr-2 w-max max-w-64 -translate-y-1/2 rounded-2xl border border-taupe3 bg-taupe1 px-3 py-1.5 text-xs text-taupe5 shadow-lg" style="top: clamp({half}px, {tipY}px, calc(100% - {half}px))">
                        <MinimapTooltip lines={tipLines} />
                    </div>
                {/if}
            </div>
        </div>
    </div>
    <button type="button" aria-label="Jump to bottom" use:tip={'Jump to bottom'} onclick={() => scrollTo(scroll.sh)} class="flex shrink-0 items-center justify-center border-l border-taupe2 bg-taupe1 text-taupe5 hover:bg-taupe2" style="height: 21px">
        <svg viewBox="0 0 20 20" fill="currentColor" style="height: 15px; width: 15px"><path d="M4 7l1.4-1.4L10 10.2l4.6-4.6L16 7l-6 6z" /></svg>
    </button>
</div>
