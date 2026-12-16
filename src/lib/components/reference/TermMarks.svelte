<!--
    The marking that reference mode's submodes share: while it shows, the terms of the text on view that have something to say are
    underlined, and hovering one shows a card. The underlines are CSS highlights (app.css), so the text's own elements are not touched.
    Only the blocks on view are scanned; more are scanned as they scroll into sight.
-->
<script>
    import { onMount } from 'svelte';
    import { chosen } from '#lib/utilities/wikiTerms.js';

    /** @typedef {import('#lib/utilities/wikiTerms.js').Candidate} Term */
    /**
     * @type {{
     *     monocle: import('#lib/monocle/monocle.svelte.js').Monocle,
     *     highlight: string,
     *     find: (text: string) => Term[],
     *     ask: (terms: Term[]) => Promise<{ keys: Record<string, string | null>, failed?: boolean }>,
     *     most: number,
     *     open: (key: string) => Promise<any>,
     *     done: string,
     *     children: import('svelte').Snippet<[any]>
     * }}
     */
    let { monocle, highlight, find, ask, most, open, done, children } = $props();

    /** the elements holding a passage of the text, in the various views */
    const BLOCKS = '.md, [data-para] p, [data-node] p, p.para-text';
    /** term to what it is looked up by (null: nothing to show), for as long as the pane shows */
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a cache: nothing shows from it directly
    const keys = /** @type {Map<string, string | null>} */ (new Map());

    let status = $state('Looking through the text…');
    /** @type {{ range: Range, key: string }[]} */
    let marks = [];
    /** @type {{ data: any, x: number, y: number, below: boolean } | null} */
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
            return { found: find(text), range };
        });
        marks = passages.flatMap(({ found, range }) => chosen(found, keys).map((c) => ({ range: range(c.start, c.end), key: c.title })));
        CSS.highlights?.set(highlight, new Highlight(...marks.map((m) => m.range)));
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
        for (const { found } of paint()) for (const c of found) if (!keys.has(c.term)) unknown.set(c.term, { ...c, det: c.det || !!unknown.get(c.term)?.det });
        const terms = [...unknown.values()];
        let failed = false;
        for (let i = 0; i < terms.length && !gone; i += most) {
            status = 'Looking through the text…';
            try {
                const data = await ask(terms.slice(i, i + most));
                failed ||= !!data.failed;
                for (const [term, key] of Object.entries(data.keys)) keys.set(term, key);
                if (!gone) paint();
            } catch {
                failed = true;
                break;
            }
        }
        status = failed ? 'Some words could not be looked up. Scroll to try again.' : done;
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
        if (target?.closest('[data-term-card]')) return void clearTimeout(closeTimer);
        const mark = target && monocle.edits.mainPane?.contains(target) ? markAt(e.clientX, e.clientY) : undefined;
        const key = mark?.key ?? '';
        if (key === over) return;
        over = key;
        if (!mark) return close();
        clearTimeout(openTimer);
        const rect = mark.range.getClientRects()[0];
        openTimer = setTimeout(async () => {
            const data = await open(key).catch(() => null);
            if (!data || over !== key) return;
            clearTimeout(closeTimer);
            const below = rect.top < window.innerHeight / 2;
            card = { data, x: rect.left + rect.width / 2, y: below ? rect.bottom : rect.top, below };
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
            if (e.target instanceof Element && e.target.closest('[data-term-card]')) return;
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
            CSS.highlights?.delete(highlight);
        };
    });
</script>

<p role="status">{status}</p>

{#if card}
    <div
        data-term-card
        role="tooltip"
        onpointerleave={close}
        class="fixed z-[60] w-80 overflow-y-auto rounded-2xl border border-taupe3 bg-taupe1 p-4 text-sm text-taupe5 shadow-lg"
        style="max-height: {(card.below ? window.innerHeight - card.y : card.y) - 12}px; left: clamp(8px, calc({card.x}px - 10rem), calc(100vw - 20.5rem)); {card.below ? `top: ${card.y + 4}px` : `bottom: ${window.innerHeight - card.y + 4}px`}"
    >
        {@render children(card.data)}
    </div>
{/if}
