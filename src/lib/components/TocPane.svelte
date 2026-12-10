<!-- A table of contents: the headers as the tree view's indented tree, one row each, each hung from the header above it of a higher level by an elbow, a dot (the minimaps' colour) at the end of each. A handle on its right edge sets its width, which is remembered. -->
<script>
    import { tip } from '#lib/utilities/menuTip.svelte.js';

    /** @type {{ rows: { id: number, title: string, depth: number, parent: number, color: string }[], here?: number | null, onpick: (id: number) => void }} */
    let { rows, here = null, onpick } = $props();

    const ROW = 22;
    const PAD = 14;
    const MIN = 120;
    const MAX = 640;
    const KEY = 'exegeezer.tocWidth';
    const clamp = (/** @type {number} */ w) => Math.min(MAX, Math.max(MIN, w));
    let width = $state(typeof localStorage === 'undefined' ? 288 : clamp(Number(localStorage.getItem(KEY)) || 288));
    let dragging = $state(false);
    let from = { x: 0, w: 0 };
    const save = () => localStorage.setItem(KEY, String(width));
    function down(/** @type {PointerEvent & { currentTarget: HTMLElement }} */ e) {
        dragging = true;
        from = { x: e.clientX, w: width };
        e.currentTarget.setPointerCapture(e.pointerId);
    }
    function move(/** @type {PointerEvent} */ e) {
        if (dragging) width = clamp(from.w + e.clientX - from.x);
    }
    function up() {
        if (!dragging) return;
        dragging = false;
        save();
    }
    function key(/** @type {KeyboardEvent} */ e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        width = clamp(width + (e.key === 'ArrowRight' ? 16 : -16));
        save();
    }
    const x = (/** @type {number} */ depth) => PAD + depth * ROW;
    const y = (/** @type {number} */ row) => row * ROW + ROW / 2;
    const links = $derived(rows.flatMap((r, i) => (r.parent < 0 ? [] : [`M${x(rows[r.parent].depth)},${y(r.parent)}V${y(i)}h${ROW}`])));
</script>

<nav aria-label="Table of contents" class="shrink-0 overflow-x-hidden overflow-y-auto border-r border-taupe2 bg-taupe1 py-3 text-sm text-taupe5" style="width: {width}px">
    <ul class="relative" style="height: {rows.length * ROW}px">
        {#each rows as h, i (h.id)}
            <li class="absolute inset-x-0" style="top: {i * ROW}px; height: {ROW}px">
                <button type="button" onclick={() => onpick(h.id)} use:tip={h.title} data-tip-place="below" aria-current={here === h.id ? 'location' : undefined} class="block h-full w-full cursor-pointer truncate pr-3 text-left hover:bg-taupe2 {here === h.id ? 'bg-taupe2 font-semibold text-dark' : ''}" style="padding-left: {x(h.depth) + 10}px">{h.title || 'Untitled'}</button>
            </li>
        {/each}
        <!-- the elbows and dots, over the rows so a hovered row doesn't cover them -->
        <svg aria-hidden="true" class="pointer-events-none absolute inset-0 h-full w-full overflow-visible" fill="none" stroke="var(--color-taupe4)">
            {#each links as d (d)}<path {d} />{/each}
            {#each rows as h, i (h.id)}<circle cx={x(h.depth)} cy={y(i)} r="4" fill={h.color} stroke="none" />{/each}
        </svg>
    </ul>
</nav>
<div
    role="separator"
    aria-orientation="vertical"
    aria-label="Resize the table of contents"
    aria-valuenow={width}
    aria-valuemin={MIN}
    aria-valuemax={MAX}
    tabindex="0"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    onkeydown={key}
    class="w-1 shrink-0 cursor-col-resize touch-none transition-colors hover:bg-accent {dragging ? 'bg-accent' : 'bg-taupe2'}"
></div>
