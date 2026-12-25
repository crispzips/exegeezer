<!-- what the finder has found, marked in the text shown: CSS highlights (app.css), so the text's own elements are not touched -->
<script>
    import { BLOCKS, readBlock } from '#lib/utilities/blockText.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();

    /** headings are shown only to place what is found: they are not searched, so not marked */
    const SKIP = 'h1, h2, h3, h4, h5, h6, button, sup, .footnote-ref, .katex, math';

    $effect(() => {
        const { test, spans } = monocle.doc.search;
        const pane = monocle.edits.mainPane;
        if (!test || !pane || !CSS.highlights) return;
        function paint() {
            const blocks = [...(pane?.querySelectorAll(BLOCKS) ?? [])].filter((el) => !el.parentElement?.closest('.md'));
            const ranges = blocks.flatMap((el) => {
                const { text, range } = readBlock(el, SKIP);
                return spans(text).map(([from, to]) => range(from, to));
            });
            CSS.highlights.set('finder', new Highlight(...ranges));
        }
        // (painted again whenever the text shown changes: scrolled into being, another view, a paragraph opened)
        /** @type {ReturnType<typeof setTimeout> | undefined} */
        let timer;
        const later = () => {
            clearTimeout(timer);
            timer = setTimeout(paint, 100);
        };
        const watcher = new MutationObserver(later);
        watcher.observe(pane, { childList: true, subtree: true, characterData: true });
        later();
        return () => {
            clearTimeout(timer);
            watcher.disconnect();
            CSS.highlights.delete('finder');
        };
    });
</script>
