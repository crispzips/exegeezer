<!--
    Reference mode, Wikipedia submode: while it shows, the nouns of the text on view that have a Wikipedia article are underlined, and
    hovering one shows the article's blurb and picture. The underlines are CSS highlights (app.css), so the text's own elements are not touched.
    Only the blocks on view are scanned; more are scanned as they scroll into sight.
-->
<script>
    import { onMount } from 'svelte';
    import { candidates, chosen } from '#lib/utilities/wikiTerms.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();

    /** the elements holding a passage of the text, in the various views */
    const BLOCKS = '.md, [data-para] p, [data-node] p, p.para-text';
    const HIGHLIGHT = 'wikipedia';
    /** term to title (null: no article), for as long as the page is open */
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a cache: nothing shows from it directly
    const titles = /** @type {Map<string, string | null>} */ (new Map());

    let status = $state('Looking through the text…');
    /** @type {{ range: Range, title: string }[]} */
    let marks = [];
    /** @type {{ title: string, extract: string, image: string | null, url: string, x: number, y: number, below: boolean } | null} */
    let card = $state(null);
    /** the term under the pointer */
    let over = '';
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let openTimer;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let closeTimer;

    /** a block's text, and a way to turn places in it back into a range @param {Element} block */
    function read(block) {
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
            acceptNode: (n) => (n.parentElement?.closest('code, pre, button, sup, .footnote-ref, .katex') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
        });
        /** @type {{ node: Node, at: number }[]} */
        const nodes = [];
        let text = '';
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            nodes.push({ node: n, at: text.length });
            text += n.textContent;
        }
        /** @param {number} start @param {number} end */
        const range = (start, end) => {
            const r = document.createRange();
            const from = /** @type {{ node: Node, at: number }} */ (nodes.findLast((n) => n.at <= start));
            const to = /** @type {{ node: Node, at: number }} */ (nodes.findLast((n) => n.at < end));
            r.setStart(from.node, start - from.at);
            r.setEnd(to.node, end - to.at);
            return r;
        };
        return { text, range };
    }

    /** the blocks of text on view (only the outermost, so that nothing is read twice) */
    function onView() {
        const all = [...(monocle.edits.mainPane?.querySelectorAll(BLOCKS) ?? [])].filter((el) => !el.parentElement?.closest('.md'));
        return all.filter((el) => {
            const r = el.getBoundingClientRect();
            return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
        });
    }

    function paint() {
        const passages = onView().map((el) => {
            const { text, range } = read(el);
            return { found: candidates(text), range };
        });
        marks = passages.flatMap(({ found, range }) => chosen(found, titles).map((c) => ({ range: range(c.start, c.end), title: c.title })));
        CSS.highlights?.set(HIGHLIGHT, new Highlight(...marks.map((m) => m.range)));
        return passages;
    }

    let scanning = false;
    let again = false;
    let gone = false;
    async function scan() {
        if (scanning) return void (again = true);
        scanning = true;
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        const unknown = new Map();
        for (const { found } of paint()) for (const c of found) if (!titles.has(c.term)) unknown.set(c.term, { term: c.term, proper: c.proper, det: c.det || !!unknown.get(c.term)?.det });
        const terms = [...unknown.values()];
        let failed = false;
        for (let i = 0; i < terms.length && !gone; i += 100) {
            status = 'Looking through the text…';
            try {
                const res = await fetch('/api/wikipedia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ terms: terms.slice(i, i + 100) }) });
                if (!res.ok) throw new Error();
                const data = await res.json();
                failed ||= data.failed;
                for (const [term, title] of Object.entries(data.titles)) titles.set(term, /** @type {string | null} */ (title));
                if (!gone) paint();
            } catch {
                failed = true;
                break;
            }
        }
        status = failed ? 'Some words could not be looked up. Scroll to try again.' : 'Hover an underlined word to read about it.';
        scanning = false;
        if (again && !gone) {
            again = false;
            scan();
        }
    }

    function close() {
        clearTimeout(openTimer);
        clearTimeout(closeTimer);
        closeTimer = setTimeout(() => (card = null), 200);
    }

    /** the mark under a point @param {number} x @param {number} y */
    const markAt = (x, y) => marks.find((m) => [...m.range.getClientRects()].some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom));

    /** @param {PointerEvent} e */
    function move(e) {
        const target = e.target instanceof Element ? e.target : null;
        if (target?.closest('[data-wiki-card]')) return void clearTimeout(closeTimer);
        const mark = target && monocle.edits.mainPane?.contains(target) ? markAt(e.clientX, e.clientY) : undefined;
        const title = mark?.title ?? '';
        if (title === over) return;
        over = title;
        if (!mark) return close();
        clearTimeout(openTimer);
        const rect = mark.range.getClientRects()[0];
        openTimer = setTimeout(async () => {
            const res = await fetch(`/api/wikipedia?title=${encodeURIComponent(title)}`).catch(() => null);
            if (!res?.ok || over !== title) return;
            const data = await res.json();
            clearTimeout(closeTimer);
            const below = rect.top < window.innerHeight / 2;
            card = { ...data, x: rect.left + rect.width / 2, y: below ? rect.bottom : rect.top, below };
        }, 250);
    }

    onMount(() => {
        /** @type {ReturnType<typeof setTimeout> | undefined} */
        let timer;
        const later = () => {
            clearTimeout(timer);
            timer = setTimeout(scan, 300);
        };
        /** @param {Event} e */
        const scrolled = (e) => {
            if (e.target instanceof Element && e.target.closest('[data-wiki-card]')) return;
            card = null;
            over = '';
            later();
        };
        // (not for the pane's own changes, or a failed lookup would set off the next one)
        const watcher = new MutationObserver((changes) => {
            if (changes.some((c) => !(c.target instanceof Element ? c.target : c.target.parentElement)?.closest('[aria-label="Reference"]'))) later();
        });
        if (monocle.edits.mainPane) watcher.observe(monocle.edits.mainPane, { childList: true, subtree: true, characterData: true });
        window.addEventListener('scroll', scrolled, true);
        window.addEventListener('resize', later);
        window.addEventListener('pointermove', move);
        scan();
        return () => {
            gone = true;
            watcher.disconnect();
            window.removeEventListener('scroll', scrolled, true);
            window.removeEventListener('resize', later);
            window.removeEventListener('pointermove', move);
            for (const t of [timer, openTimer, closeTimer]) clearTimeout(t);
            CSS.highlights?.delete(HIGHLIGHT);
        };
    });
</script>

<p role="status">{status}</p>

{#if card}
    <div
        data-wiki-card
        role="tooltip"
        onpointerleave={close}
        class="fixed z-[60] w-80 overflow-y-auto rounded-2xl border border-taupe3 bg-taupe1 p-4 text-sm text-taupe5 shadow-lg"
        style="max-height: {(card.below ? window.innerHeight - card.y : card.y) - 12}px; left: clamp(8px, calc({card.x}px - 10rem), calc(100vw - 20.5rem)); {card.below ? `top: ${card.y + 4}px` : `bottom: ${window.innerHeight - card.y + 4}px`}"
    >
        {#if card.image}<img src={card.image} alt="" class="mb-3 max-h-36 w-full rounded-lg object-contain" />{/if}
        <p class="mb-1 font-bold">{card.title}</p>
        <p>{card.extract}</p>
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- an outside address -->
        <p class="mt-2 text-xs text-grey3"><a href={card.url} target="_blank" rel="noopener noreferrer" class="underline">Wikipedia</a>, CC BY-SA</p>
    </div>
{/if}
