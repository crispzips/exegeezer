<!-- the finder: a search field under the title bar; what is found is what the views show (see finder.js) -->
<script>
    import { onDestroy, untrack } from 'svelte';
    import { X } from '@boxicons/svelte';
    import IconButton from '#lib/components/IconButton.svelte';
    import FinderMarks from './FinderMarks.svelte';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    const { doc } = $derived(monocle);

    let typed = $state(untrack(() => monocle.doc.query));
    // (a query set from elsewhere, such as a term of the index, is shown in the field)
    $effect(() => {
        typed = monocle.doc.query;
    });
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    // (searched a moment after the typing stops: a long text is not drawn again at every letter)
    function search() {
        clearTimeout(timer);
        timer = setTimeout(() => (doc.query = typed), 200);
    }
    onDestroy(() => clearTimeout(timer));

    /** @param {HTMLInputElement} node */
    const focus = (node) => (node.focus(), node.select());

    const count = (/** @type {{ level?: number }[]} */ list) => list.filter((p) => !p.level).length;
    const tally = $derived(doc.search.test ? `${count(doc.filtered)} of ${count(doc.shown)} paragraphs` : '');
</script>

<FinderMarks {monocle} />
<div role="search" class="flex shrink-0 items-center gap-3 border-b border-taupe2 bg-taupe1 px-6 py-2 text-sm text-dark">
    <input
        type="text"
        bind:value={typed}
        oninput={search}
        onkeydown={(e) => e.key === 'Escape' && (e.stopPropagation(), doc.closeFinder())}
        use:focus
        aria-label="Find in this text"
        placeholder='words, "a phrase", /a pattern/, AND, OR'
        spellcheck="false"
        autocomplete="off"
        dir="auto"
        class="min-w-0 flex-1 rounded-md px-3 py-1"
    />
    <span role="status" class="shrink-0 {doc.search.error ? '' : 'text-grey3'}">{doc.search.error || tally}</span>
    <IconButton icon={X} label="Close the Finder" place="below" data-symbolism-keep onclick={doc.closeFinder} />
</div>
