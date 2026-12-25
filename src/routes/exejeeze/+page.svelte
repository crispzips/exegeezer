<!--
    The Monocle: the main exegeezer page. What it holds and does lives in `#lib/monocle/` (one file per concern, joined by `Monocle`);
    its parts are drawn by `#lib/components/monocle/`.
-->
<script>
    import { tick } from 'svelte';
    import { Monocle } from '#lib/monocle/monocle.svelte.js';
    import TabStrip from '#lib/components/monocle/TabStrip.svelte';
    import TitleBar from '#lib/components/monocle/TitleBar.svelte';
    import FinderBar from '#lib/components/monocle/FinderBar.svelte';
    import BeginTree from '#lib/components/monocle/BeginTree.svelte';
    import { help } from '#lib/monocle/help.svelte.js';
    import MainViewer from '#lib/components/monocle/MainViewer.svelte';
    import ReferencePane from '#lib/components/reference/ReferencePane.svelte';
    import ViewerMenu from '#lib/components/monocle/ViewerMenu.svelte';
    import LoadTextModal from '#lib/components/monocle/LoadTextModal.svelte';
    import RallySetup from '#lib/components/RallySetup.svelte';
    import BusyOverlay from '#lib/components/BusyOverlay.svelte';
    import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
    import NewTextDialog from '#lib/components/NewTextDialog.svelte';
    import TextSettingsModal from '#lib/components/TextSettingsModal.svelte';
    import TextHeadModal from '#lib/components/TextHeadModal.svelte';
    import CharactersModal from '#lib/components/monocle/CharactersModal.svelte';
    import NewItemChooser from '#lib/components/NewItemChooser.svelte';
    import EditModal from '#lib/components/EditModal.svelte';
    import MapModal from '#lib/components/MapModal.svelte';
    import OwnTextsDialog from '#lib/components/OwnTextsDialog.svelte';
    import OpenSourcesDialog from '#lib/components/OpenSourcesDialog.svelte';
    import BubbleChooser from '#lib/components/BubbleChooser.svelte';
    import BubblePicker from '#lib/components/BubblePicker.svelte';
    import ParagraphPicker from '#lib/components/ParagraphPicker.svelte';
    import BeadMap from '#lib/components/BeadMap.svelte';
    import BeadWindow from '#lib/components/BeadWindow.svelte';
    import LinkageWindow from '#lib/components/LinkageWindow.svelte';

    /** the layout's data: `user` is the signed-in user, or null (then the app shows the example text and nothing else works) */
    let { data } = $props();

    const monocle = new Monocle(() => data);
    const { doc, tabs, edits, load, settings, commenting, rally, whole, beading } = monocle;
    const editing = $derived(settings.editing);

    // in the Help tab, hovering (or focusing) a keyword that links to a section rings the interface components it describes
    $effect(() => {
        // (read here so that a menu that changes with the mode or view is lit again when it appears)
        void [settings.mode, settings.view, tabs.list.length];
        const id = doc.help ? help.hovered : null;
        queueMicrotask(() => help.highlight(id));
        // (and a component that appears later, such as a slider in a submenu that was opened, is lit as it arrives)
        let frame = 0;
        const watcher = id ? new MutationObserver(() => (frame ||= requestAnimationFrame(() => ((frame = 0), help.highlight(id))))) : null;
        watcher?.observe(document.body, { childList: true, subtree: true });
        return () => {
            watcher?.disconnect();
            cancelAnimationFrame(frame);
            help.highlight(null);
        };
    });

    /** cmd/ctrl+F opens the finder, or goes back to its field, in place of the browser's find (which is left where there is no
     * finder, and over an open window) @param {KeyboardEvent} e */
    async function findKey(e) {
        if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'f') return;
        if (doc.noText || settings.beading || doc.help || document.querySelector('dialog[open], [aria-modal="true"]')) return;
        e.preventDefault();
        doc.finderOpen = true;
        await tick();
        const field = /** @type {HTMLInputElement | null} */ (document.querySelector('[role="search"] input'));
        field?.focus();
        field?.select();
    }

    /** the section a keyword links to, if the event is on one @param {EventTarget | null} target */
    const keywordSection = (target) => (doc.help && target instanceof Element ? target.closest('a[href^="#help-"]')?.getAttribute('href')?.slice('#help-'.length) : undefined) ?? null;
</script>

<!-- Main pane -->
<div class="flex h-screen bg-taupe1">
    <div class="flex min-w-0 flex-1 flex-col" bind:this={edits.mainPane}>
        {#if monocle.authed && tabs.list.length}
            <TabStrip {monocle} />
        {/if}
        <!-- there is no title until a text has been seeded -->
        {#if !doc.noText}
            <TitleBar {monocle} />
        {/if}
        {#if doc.finderOpen && !doc.noText && !settings.beading && !doc.help}
            <FinderBar {monocle} />
        {/if}
        <div class="relative min-h-0 flex-1">
            {#if doc.noText && monocle.authed && !doc.publicized && !(settings.view === 'rally' && rally.started)}
                <BeginTree {monocle} />
            {/if}
            <MainViewer {monocle} />
        </div>
        {#if !settings.beading && settings.view !== 'rally' && monocle.authed && !doc.help}
            <ReferencePane {monocle} />
        {/if}
    </div>

    <!-- Vertical menu column -->
    <ViewerMenu {monocle} />
</div>

<BusyOverlay label={load.busyLabel} />
{#if edits.chooser}
    <!-- the const keeps the props steady while the choice is closing (chooser is already null by then) -->
    {@const c = edits.chooser}
    <NewItemChooser
        rect={c.rect}
        first={edits.lastKind}
        levels={c.levels}
        level={c.level}
        oncancel={() => (edits.chooser = null)}
        onpick={(kind, level) => {
            const pick = edits.chooser?.pick;
            edits.chooser = null;
            pick?.(kind, level);
        }}
    />
{/if}
<RallySetup bind:open={rally.setupOpen} writing={editing} bind:size={settings.rallySize} bind:speed={settings.rallySpeed} onstart={rally.start} />
<ConfirmDialog bind:request={doc.deleteRequest} />
<NewTextDialog bind:request={doc.newTextRequest} />
<TextSettingsModal bind:request={whole.settingsRequest} onsaved={whole.refresh} />
<TextHeadModal bind:request={whole.headRequest} />
<CharactersModal bind:open={settings.charactersOpen} title={doc.title} textId={doc.id} bind:only={doc.only} editable={settings.editing && !doc.publicized} characters={doc.characters} onlook={(id, look) => (doc.characters = doc.characters.map((c) => (c.id === id ? { ...c, ...look } : c)))} />
<MapModal bind:open={edits.mapOpen} markdown={doc.markdown} onrearrange={editing ? edits.moveFromPreview : undefined} writing={editing} onmove={editing ? edits.moveFromMap : undefined} onmatter={editing ? edits.setMatter : undefined} ontype={editing ? edits.setType : undefined} onadd={editing ? edits.addSectionFromMap : undefined} onsplit={editing ? edits.splitFromMap : undefined} onundo={editing ? doc.undo : undefined} onredo={editing ? doc.redo : undefined} canundo={doc.history.canUndo} canredo={doc.history.canRedo} title={doc.title} paragraphs={editing ? doc.items : doc.shown} onnavigate={edits.goToSection} />
<OwnTextsDialog bind:open={load.ownTextsOpen} beading={settings.beading} copying={load.copying} onchoose={load.onOwnTextChosen} />
<OpenSourcesDialog bind:open={load.openSourcesOpen} onchoose={load.onWebTextChosen} />
<EditModal bind:request={edits.editRequest} list={doc.items} textId={doc.id} commentary={doc.standing.type === 'commentary'} canDistill={doc.standing.access === 'author'} ready={() => doc.queue} onsave={edits.saveEdit} />

<LoadTextModal {monocle} />

<!-- beadwork: what to put in an empty place, which text to bubble, and the windows of a bead and a linkage -->
{#if beading.chooser}
    {@const c = beading.chooser}
    <BubbleChooser
        x={c.x}
        y={c.y}
        oncancel={() => (beading.chooser = null)}
        onpick={(kind) => {
            // (read before the choice closes: the const above goes with it)
            const place = beading.chooser;
            beading.chooser = null;
            if (!place) return;
            if (kind === 'paragraph') beading.addParagraph(place);
            else if (kind === 'load') beading.loadingAt = place;
            else beading.picking = place;
        }}
    />
{/if}
<BubblePicker
    open={!!beading.picking}
    textId={doc.id}
    onclose={() => (beading.picking = null)}
    onchoose={(id) => {
        const place = beading.picking;
        beading.picking = null;
        if (place) beading.addText(place, id);
    }}
/>
<ParagraphPicker
    open={!!beading.loadingAt}
    textId={doc.id}
    onclose={() => (beading.loadingAt = null)}
    onchoose={(from) => {
        const place = beading.loadingAt;
        beading.loadingAt = null;
        if (place) beading.addLoaded(place, from);
    }}
/>
<BeadMap {monocle} />
<BeadWindow {monocle} />
<LinkageWindow {monocle} />

<svelte:window
    onpointerover={(e) => (help.hovered = keywordSection(e.target))}
    onfocusin={(e) => (help.hovered = keywordSection(e.target))}
    onfocusout={() => (help.hovered = null)}
    onpointerdowncapture={(e) => commenting.pointerDown(e.target)}
    onclickcapture={(e) => {
        // a link in the documentation to another section of it
        const a = e.target instanceof Element ? e.target.closest('a[href^="#help-"]') : null;
        if (a && doc.help) {
            e.preventDefault();
            e.stopPropagation();
            return void help.goToSection(/** @type {string} */ (a.getAttribute('href')).slice('#help-'.length));
        }
        commenting.clickAway(e);
    }}
    onclick={load.onWindowClick}
    onkeydown={(e) => {
        findKey(e);
        edits.onKeydown(e);
        commenting.onKeydown(e);
    }}
/>
