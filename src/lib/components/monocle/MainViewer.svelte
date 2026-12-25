<!-- The open text: a beadwork on its board; a linear text in whichever view is chosen, each wired to what the mode allows -->
<script>
    import { tip } from '#lib/utilities/menuTip.svelte.js';
    import { FlagChequered } from '@boxicons/svelte';
    import ParagraphViewer from '#lib/components/ParagraphViewer.svelte';
    import CascadingViewer from '#lib/components/CascadingViewer.svelte';
    import HierarchyViewer from '#lib/components/HierarchyViewer.svelte';
    import TreeViewer from '#lib/components/TreeViewer.svelte';
    import RawViewer from '#lib/components/RawViewer.svelte';
    import WaterfallViewer from '#lib/components/WaterfallViewer.svelte';
    import StageViewer from '#lib/components/StageViewer.svelte';
    import RallyViewer from '#lib/components/RallyViewer.svelte';
    import RallyWriter from '#lib/components/RallyWriter.svelte';
    import BeadBoard from '#lib/components/BeadBoard.svelte';
    import { ZOOMS } from '#lib/monocle/settings.svelte.js';
    import { provideIndexTerms } from '#lib/monocle/indexTerms.svelte.js';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    // the terms of an index in the back matter are links into the finder
    // svelte-ignore state_referenced_locally
    provideIndexTerms(monocle);
    const { doc, tabs, settings, appearance, edits, commenting, rally, beading } = $derived(monocle);
    const authed = $derived(monocle.authed);
    /** filtered to some characters or by the finder: only those paragraphs are drawn, and none of it is written into (a change made among paragraphs out of sight could land anywhere) */
    const filtering = $derived(doc.filtering);
    const shown = $derived(doc.filtered);
    const matter = $derived(filtering ? { front: [], back: [] } : doc.matter);
    const editing = $derived(settings.editing && !filtering);
    /** a double-click writes, while reading */
    const onwrite = $derived(authed && !filtering && !editing && !settings.commenting ? edits.writeAt : undefined);
    const oncomment = $derived(authed && settings.commenting ? commenting.commentAt : undefined);
    const onfocusitem = (/** @type {string} */ id) => (doc.focusId = id);
    const onstartedit = () => (doc.startEditId = null);
</script>

{#if settings.beading}
    <!-- (an empty tab shows only the tree of buttons) -->
    {#if doc.tessellation}
        <!-- a board per text: each is shown whole when it is opened -->
        {#key doc.id}<BeadBoard {monocle} bind:this={beading.board} />{/key}
    {/if}
{:else}
<!-- Text appearance (every view): the settings reach the views as CSS variables, which app.css turns into sizes and spacing -->
{#key tabs.activeKey}
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div onclickcapture={commenting.pickCapture} ondblclickcapture={commenting.pickCapture} onmousedowncapture={commenting.pickCapture} class="h-full {appearance.on ? 'appearance' : ''} {appearance.on && appearance.lineChanged ? 'ta-line' : ''} {appearance.on && appearance.paraChanged ? 'ta-para' : ''}" style={appearance.on ? appearance.style : undefined}>
{#if settings.view === 'linear'}
    <ParagraphViewer split={editing ? edits.split : undefined} onsplit={editing ? edits.splitInView : undefined} lock={editing ? doc.locks : undefined} onleave={edits.leftBubble} {onwrite} comments={commenting.anchored} {oncomment} picked={commenting.shownMarks} onnewitem={editing ? edits.askNew : undefined} paragraphs={shown} startEditId={doc.startEditId} {onstartedit} focusId={doc.focusId} {onfocusitem} matter={matter} markdown={doc.markdown} commentsLeft={settings.commentsLeft} onflipcomments={() => (settings.commentsLeft = !settings.commentsLeft)} zoom={ZOOMS[settings.zoomStep]} toc={settings.tocOpen} empty="" synopsis ontocmove={editing ? edits.moveFromToc : undefined} ondelete={editing ? edits.requestDelete : undefined} onexpand={editing ? (r) => (edits.editRequest = r) : undefined} onmove={editing ? edits.moveByDrag : undefined} oninject={editing ? edits.injectRequest : undefined} onedit={editing ? edits.editParagraph : undefined} />
{:else if settings.view === 'rally' && settings.mode === 'commenting'}
    <!-- commenting isn't available in rally view yet: the view stays inactive and says so -->
    <div class="flex h-full items-center justify-center px-8 text-center text-grey3" role="status">
        <p class="max-w-sm">Commenting isn't available in Rally view yet. Switch to another view to comment.</p>
    </div>
{:else if settings.view === 'rally'}
    <!-- with no text there is nothing to pace, or to write into: only the Seed a text button shows -->
    {#if rally.started}
        {#if editing}
            <RallyWriter paragraphs={shown} size={settings.rallySize} bind:speed={settings.rallySpeed} bind:playing={rally.playing} oninject={rally.injectLine} ondelete={edits.requestDelete} focusId={doc.focusId} {onfocusitem} />
        {:else}
            <RallyViewer paragraphs={shown} size={settings.rallySize} bind:speed={settings.rallySpeed} bind:playing={rally.playing} focusId={doc.focusId} {onfocusitem} empty="" />
        {/if}
    {:else if !doc.noText}
        <!-- the rally has not started: an empty pane with the violet flag, which opens the setup -->
        <div class="flex h-full items-center justify-center">
            <button onclick={() => (rally.setupOpen = true)} aria-label="Rally on!" use:tip={'Rally on!'} data-tip-place="below" class="inline-flex items-center justify-center rounded-md bg-accent px-6 py-3 text-taupe1 hover:bg-accent/90"><FlagChequered class="text-taupe1!" width={28} height={28} /></button>
        </div>
    {/if}
{:else if settings.view === 'tree'}
    <!-- a picture of the text's structure: nothing in it is written or commented on; paragraphs clicked in it are read beside it -->
    <TreeViewer previewing={doc.standing.productionStatus === 'pre-import' ? (doc.id ?? '') : ''} paragraphs={shown} title={doc.title} layout={settings.treeLayout} markdown={doc.markdown} {onfocusitem} empty="" {editing} list={filtering ? shown : doc.items} onedit={editing ? edits.editParagraph : undefined} onrename={editing ? edits.renameSectionTitle : undefined} onmove={editing ? edits.moveTo : undefined} ondelete={editing ? edits.requestDelete : undefined} onexpand={editing ? (r) => (edits.editRequest = r) : undefined} lock={editing ? doc.locks : undefined} textId={doc.id} commentary={doc.standing.type === 'commentary'} canDistill={doc.standing.access === 'author'} ready={() => doc.queue} split={editing ? edits.split : undefined} onsplit={editing ? edits.splitInView : undefined} />
{:else if settings.view === 'characters'}
    <!-- a text's speakers, each in a column of their own: read-only (nothing in it is written or commented on) -->
    {#if doc.characters.length && settings.characterSubview === 'stage'}
        <StageViewer paragraphs={doc.search.test ? shown : doc.shown} only={doc.only} characters={doc.characters} focusId={doc.focusId} {onfocusitem} />
    {:else if doc.characters.length}
        <WaterfallViewer paragraphs={shown} only={doc.only} characters={doc.characters} compact={settings.waterfallCompact} sort={settings.characterSort} {onfocusitem} />
    {:else}
        <div class="flex h-full items-center justify-center px-8 text-center text-grey3" role="status"><p class="max-w-sm">This text has no characters. Switch to another view.</p></div>
    {/if}
{:else if settings.view === 'raw'}
    <!-- the text's source, as Markdown or as JSON: to read and copy, or in writing mode to type into -->
    <RawViewer items={filtering ? shown : doc.items} format={settings.rawFormat} {editing} toc={settings.tocOpen} oncommit={editing ? doc.commit : undefined} />
{:else if settings.view === 'cascading'}
    <CascadingViewer split={editing ? edits.split : undefined} onsplit={editing ? edits.splitInView : undefined} lock={editing ? doc.locks : undefined} ondelete={editing ? edits.requestDelete : undefined} onleave={edits.leftBubble} {onwrite} comments={commenting.anchored} {oncomment} picked={commenting.shownMarks} bind:this={edits.hierarchy} onrename={editing ? edits.renameSectionTitle : undefined} focusId={doc.focusId} {onfocusitem} exploded={settings.exploded} paragraphs={shown} empty="" onmove={editing ? edits.moveByDrag : undefined} onadd={editing ? edits.addAtGap : undefined} onnewitem={editing ? edits.askNew : undefined} onedit={editing ? edits.editParagraph : undefined} markdown={doc.markdown} />
{:else}
    <HierarchyViewer split={editing ? edits.split : undefined} onsplit={editing ? edits.splitInView : undefined} lock={editing ? doc.locks : undefined} onleave={edits.leftBubble} {onwrite} comments={commenting.anchored} {oncomment} picked={commenting.shownMarks} onrename={editing ? edits.renameSectionTitle : undefined} onnewitem={editing ? edits.askNew : undefined} bind:this={edits.hierarchy} startEditId={doc.startEditId} {onstartedit} focusId={doc.focusId} {onfocusitem} paragraphs={shown} matter={matter} empty="" ondelete={editing ? edits.requestDelete : undefined} onexpand={editing ? (r) => (edits.editRequest = r) : undefined} onmove={editing ? edits.moveByDrag : undefined} oninject={editing ? edits.injectRequest : undefined} onedit={editing ? edits.editParagraph : undefined} markdown={doc.markdown} />
{/if}
</div>
{/key}
{/if}
