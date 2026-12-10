<!-- Raw view: the text as it is stored, colour coded, as Markdown (the paragraphs as written, headers marked with #) or as JSON (a hierarchy of sections and paragraphs). Read-only, until writing: then it is typed into, and what is typed is read back into the text once it is valid. With a table of contents to its left and the two minimaps to its right, as the linear view has. -->
<script>
    import { jsonTokens, markdownTokens, RAW_COLOURS, RAW_FONT } from '#lib/utilities/rawTokens.js';
    import { markdownOf, jsonOf, itemsFromMarkdown, itemsFromJson } from '#lib/utilities/rawEdit.js';
    import { rawNodes, outline } from '#lib/utilities/rawMap.js';
    import { sameItems } from '#lib/utilities/itemChanges.js';
    import { toItems } from '#lib/monocle/items.js';
    import { sectionColor } from '#lib/utilities/sectionColor.js';
    import TocPane from '#lib/components/TocPane.svelte';
    import RawMinimaps from '#lib/components/RawMinimaps.svelte';

    /** @type {{ items: any[], format: 'md' | 'json', editing?: boolean, toc?: boolean, oncommit?: (items: any[]) => boolean }} */
    let { items, format, editing = false, toc = false, oncommit } = $props();

    const source = $derived(format === 'json' ? jsonOf(items) : markdownOf(items));
    /** what is typed, and the source it was last made to agree with (a change to the text from elsewhere, an undo or the other format, replaces the typing) */
    let draft = $state('');
    let agreed = $state('');
    let error = $state('');
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;

    $effect(() => {
        if (source !== agreed) {
            draft = agreed = source;
            error = '';
            clearTimeout(timer);
        }
    });

    /** the source as the page shows it: what is typed, while writing */
    const shown = $derived(editing ? draft : source);
    const tokens = $derived(format === 'json' ? jsonTokens(shown) : markdownTokens(shown));

    /** Read the typing back into the text, if it can be. A reading that fails leaves the text as it was and says why. */
    const apply = () => {
        clearTimeout(timer);
        const read = format === 'json' ? itemsFromJson(draft, items) : itemsFromMarkdown(draft, items);
        if ('error' in read) {
            error = read.error;
            return;
        }
        error = '';
        if (sameItems(toItems(read.items), toItems(items))) return;
        if (oncommit?.(read.items)) agreed = format === 'json' ? jsonOf(read.items) : markdownOf(read.items);
        else draft = agreed = source; // refused: back to what the text is
    };
    const typed = () => {
        clearTimeout(timer);
        timer = setTimeout(apply, 800);
    };

    // ---- where the sections and paragraphs lie on the page, for the table of contents and the minimaps
    const nodes = $derived(rawNodes(shown, format));
    const map = $derived(outline(nodes));
    /** where each token starts, in characters */
    const starts = $derived.by(() => {
        let at = 0;
        return tokens.map(([text]) => {
            const start = at;
            at += text.length;
            return start;
        });
    });
    /** @type {HTMLDivElement | undefined} */
    let mainEl = $state();
    /** @type {HTMLDivElement | undefined} */
    let contentEl = $state();
    /** @type {HTMLPreElement | undefined} */
    let preEl = $state();
    let scroll = $state({ top: 0, ch: 1, sh: 1, w: 1 });
    /** the sections' places (px from the top of the page's scrolling area) and the global minimap's blips, measured from the page */
    let layout = $state({ ys: /** @type {number[]} */ ([]), blips: /** @type {any[]} */ ([]) });

    /** Where a character of the source is on the page: its top or bottom, in px from the top of the scrolling area. @param {number} offset @param {boolean} [bottom] */
    function yAt(offset, bottom = false) {
        if (!preEl || !mainEl || !starts.length) return 0;
        let lo = 0;
        let hi = starts.length - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (starts[mid] <= offset) lo = mid;
            else hi = mid - 1;
        }
        const el = preEl.children[lo];
        if (!el) return 0;
        const range = document.createRange();
        const text = el.firstChild;
        if (text instanceof Text) {
            const k = Math.max(0, Math.min(offset - starts[lo], text.length - 1));
            range.setStart(text, k);
            range.setEnd(text, Math.min(k + 1, text.length));
        } else range.selectNode(el);
        const rect = range.getBoundingClientRect();
        return (bottom ? rect.bottom : rect.top) - (mainEl.getBoundingClientRect().top - mainEl.scrollTop);
    }

    /** where the page is scrolled to, and its size (read from the page; never from `scroll`, which the measuring effect writes) */
    const readScroll = () => (mainEl ? { top: mainEl.scrollTop, ch: mainEl.clientHeight, sh: Math.max(mainEl.scrollHeight, 1), w: mainEl.clientWidth } : null);
    const onscroll = () => (scroll = readScroll() ?? scroll);
    function measure() {
        const now = readScroll();
        if (!now || !preEl) return;
        scroll = now;
        const sh = now.sh;
        /** @type {{ start: number, end: number, lane: number, minor: boolean, color: string | null, label: string, path: string[] }[]} */
        const specs = [];
        if (map.rows.length) {
            // a section is a blip as long as it is, in the lane of its level; text above the first one is a faint blip
            const first = map.rows[0].node.start;
            const lead = nodes.filter((n) => n.kind === 'paragraph' && n.start < first);
            if (lead.length) specs.push({ start: lead[0].start, end: lead[lead.length - 1].end, lane: 0, minor: true, color: null, label: 'Text before the first section', path: ['Text before the first section'] });
            for (const r of map.rows) specs.push({ start: r.node.start, end: r.node.end, lane: r.lane, minor: false, color: r.color, label: r.node.title, path: r.node.path });
        } else
            nodes.forEach((n, i) => specs.push({ start: n.start, end: n.end, lane: 0, minor: false, color: null, label: `Paragraph ${i + 1}`, path: [`Paragraph ${i + 1}`] }));
        layout = {
            ys: map.rows.map((r) => yAt(r.node.start)),
            blips: specs.map((s) => {
                const top = yAt(s.start);
                const bottom = yAt(Math.max(s.end - 1, s.start), true);
                return { top: (top / sh) * 100, h: ((bottom - top) / sh) * 100, lane: s.lane, minor: s.minor, color: s.color, y: top, label: s.label, path: s.path };
            })
        };
    }
    // measure again when the text or the page's size changes
    $effect(() => {
        void [tokens, nodes, toc];
        measure();
    });
    $effect(() => {
        if (!mainEl || !contentEl) return;
        const ro = new ResizeObserver(measure);
        ro.observe(mainEl);
        ro.observe(contentEl);
        return () => ro.disconnect();
    });

    const tocRows = $derived(map.rows.map((r) => ({ id: r.node.start, title: r.node.title, depth: r.depth, parent: r.parent, color: r.color })));
    /** the header the reader is under: the last that starts within the top quarter of the view */
    const here = $derived.by(() => {
        let found = null;
        map.rows.forEach((r, i) => {
            if (layout.ys[i] !== undefined && layout.ys[i] <= scroll.top + scroll.ch / 4) found = r.node.start;
        });
        return found;
    });
    /** the colour of the top-level section at the middle of the view (null: none) */
    const markerColor = $derived.by(() => {
        let found = null;
        map.rows.forEach((r, i) => {
            if (r.node.level === map.tint && layout.ys[i] !== undefined && layout.ys[i] <= scroll.top + scroll.ch / 2) found = sectionColor(r.chapter, 0);
        });
        return found;
    });
    /** @param {number} top */
    const scrollTo = (top) => mainEl?.scrollTo({ top });
</script>

<div class="flex h-full min-h-0">
    {#if toc && tocRows.length > 0}
        <TocPane rows={tocRows} {here} onpick={(start) => scrollTo(Math.max(0, yAt(start) - 16))} />
    {/if}
    <div class="flex min-w-0 flex-1 flex-col">
        <div bind:this={mainEl} {onscroll} class="min-h-0 flex-1 overflow-auto px-6 py-4">
            <div bind:this={contentEl} class="relative mx-auto max-w-4xl">
                <!-- the colour coded text; when typing, the (clear) field lies over it, the same size, and the caret and selection show through -->
                <pre bind:this={preEl} data-raw={format} class="{RAW_FONT} text-dark {editing ? 'pointer-events-none' : 'select-text'}" aria-hidden={editing}>{#each tokens as [text, kind], i (i)}<span class={RAW_COLOURS[kind]}>{text}</span>{/each}{editing ? '\n' : ''}</pre>
                {#if editing}
                    <textarea bind:value={draft} oninput={typed} onblur={apply} spellcheck="false" autocomplete="off" aria-label={format === 'json' ? 'Text as JSON' : 'Text as Markdown'} aria-invalid={!!error} class="{RAW_FONT} absolute inset-0 m-0 block h-full w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-transparent caret-dark outline-none selection:bg-blue/25"></textarea>
                {/if}
            </div>
        </div>
        {#if editing && error}
            <p role="alert" class="shrink-0 border-t border-taupe3 bg-taupe1 px-6 py-2 text-sm text-red">{error} (the text is as it was until this is fixed)</p>
        {/if}
    </div>
    {#if items.length > 0}
        <RawMinimaps {tokens} {scroll} blips={layout.blips} lanes={map.lanes} {markerColor} {scrollTo} />
    {/if}
</div>
