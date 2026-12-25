<!-- The vertical menu column: the logo; stringing or beading; then load, map, view and mode, each with the settings particular to it (beading has its map, zoom and mode) -->
<script>
    import { slide } from 'svelte/transition';
    import { cubicOut } from 'svelte/easing';
    import { tip } from '#lib/utilities/menuTip.svelte.js';
    import { ArrowOutDownCircleHalf, QuoteRightAlt, Rename, MapIcon, CompassTool, Queue, BookOpen, Redo, Sitemap, Undo, StepsDown, Bomb, Explosion, FlagChequered, Search, SearchPlus, SearchMinus, Fullscreen, TreeAlt, ChartStackedRows, Layout, GitMerge, LeftIndent, GitRepoForked, ArrowSLeft, ListUl, BracketCurly, Code, ChessPawn, ChessKnight, ArrowToTop, WaterDrop, Clock, ArrowDownWideNarrow, FileSearch } from '@boxicons/svelte';
    import { TREE_LAYOUTS } from '#lib/utilities/treeLayouts.js';
    import TheaterIcon from '#lib/components/icons/TheaterIcon.svelte';
    import CraftIcon from '#lib/components/icons/CraftIcon.svelte';
    import LogoIcon from '#lib/components/icons/LogoIcon.svelte';
    import { ZOOMS, RAW_FORMATS, VIEWS, CHARACTER_SUBVIEWS } from '#lib/monocle/settings.svelte.js';
    import { WRITING_COLOUR } from '#lib/utilities/rallyChunks.js';
    import RallyMenu from './RallyMenu.svelte';
    import ReferenceMenu from './ReferenceMenu.svelte';
    import AppearanceMenu from './AppearanceMenu.svelte';

    /** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
    let { monocle } = $props();
    const { doc, tabs, settings, edits, load, beading } = $derived(monocle);
    const craft = $derived(settings.craft);
    const authed = $derived(monocle.authed);
    const view = $derived(settings.view);
    const mode = $derived(settings.mode);
    const editing = $derived(settings.editing);
    const commenting = $derived(settings.commenting);
    /** tree view's layout, by name */
    /** the characters view's subview, by name */
    const characterSubviewName = $derived(CHARACTER_SUBVIEWS.find(([s]) => s === settings.characterSubview)?.[1] ?? '');
    const characterSortTip = $derived(settings.characterSort === 'appearance' ? 'In order of appearance: switch to prominence' : 'By prominence: switch to order of appearance');
    const treeName = $derived(TREE_LAYOUTS.find(([l]) => l === settings.treeLayout)?.[1] ?? '');

    /** a view's name @param {string} v */
    const viewName = (v) => v[0].toUpperCase() + v.slice(1);

    // The mode and view icons change with a horizontal wipe: the new icon is revealed left to right
    // while the old one is wiped away in the same direction.
    /** @param {Element} _node */
    // eslint-disable-next-line no-unused-vars
    const wipeIn = (_node) => ({ duration: 280, easing: cubicOut, css: (/** @type {number} */ t) => `clip-path: inset(0 ${(1 - t) * 100}% 0 0)` });
    /** @param {Element} _node */
    // eslint-disable-next-line no-unused-vars
    const wipeOut = (_node) => ({ duration: 280, easing: cubicOut, css: (/** @type {number} */ t) => `clip-path: inset(0 0 0 ${(1 - t) * 100}%)` });
</script>

<!-- each view's icon -->
{#snippet viewIcon(/** @type {import('#lib/monocle/settings.svelte.js').View} */ v)}
    {#if v === 'hierarchical'}<Sitemap />{:else if v === 'cascading'}<StepsDown />{:else if v === 'tree'}<TreeAlt />{:else if v === 'raw'}<Code />{:else if v === 'characters'}<ChessKnight />{:else if v === 'rally'}<FlagChequered />{:else}<Queue />{/if}
{/snippet}

<!-- each characters subview's icon -->
{#snippet subviewIcon(/** @type {string} */ sub)}
    {#if sub === 'stage'}<TheaterIcon />{:else}<WaterDrop />{/if}
{/snippet}

<!-- each tree layout's icon -->
{#snippet layoutIcon(/** @type {import('#lib/utilities/treeLayouts.js').TreeLayout} */ layout)}
    {#if layout === 'cascaded'}<Layout />{:else if layout === 'tangled'}<GitMerge />{:else if layout === 'indented'}<LeftIndent />{:else if layout === 'cluster'}<GitRepoForked />{:else}<ChartStackedRows />{/if}
{/snippet}

<nav aria-label="Menu" data-menu="column" class="fixed top-0 right-0 z-50 flex w-(--menu-w) flex-col items-center gap-1 overflow-y-auto pt-2 {!authed ? 'bottom-[14.625rem]' : monocle.admin ? 'bottom-[14.25rem]' : 'bottom-[12.125rem]'}">
    <!-- the logo, at the head of the column -->
    <span role="img" aria-label="Exegeezer" class="inline-flex p-1 text-dark"><LogoIcon /></span>
    <span aria-hidden="true" class="my-0.5 h-px w-6 shrink-0 bg-taupe3"></span>
    <!-- stringing or beading: the interface for linear texts, or for non-linear ones. A text keeps its kind, so this goes to a tab of the other kind -->
    <button
        onclick={tabs.switchCraft}
        data-help-for="stringing beading-interface"
        data-toggle
        disabled={!authed || tabs.switching}
        aria-label="{craft === 'beading' ? 'Beading' : 'Stringing'}: switch to {craft === 'beading' ? 'stringing' : 'beading'}"
        use:tip={!authed ? 'Stringing (sign in to try beading)' : craft === 'beading' ? 'Beading: non-linear texts' : 'Stringing: linear texts'}
        class="inline-grid items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 disabled:opacity-60 disabled:hover:bg-transparent"
    >
        {#key craft}
            <span in:wipeIn out:wipeOut class="inline-flex [grid-area:1/1]"><CraftIcon {craft} /></span>
        {/key}
    </button>
    <span aria-hidden="true" class="my-0.5 h-px w-6 shrink-0 bg-taupe3"></span>

    {#if craft === 'beading'}
        {#if doc.tessellation}
            <button
                onclick={() => (beading.mapOpen = true)}
                data-help-for="map beading-menu"
                aria-label="Map"
                use:tip={'Map'}
                class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2"
            >
                {#if editing}<CompassTool />{:else}<MapIcon />{/if}
            </button>
            <div class="submenu flex w-full flex-col items-center gap-1 py-1">
                <button data-help-for="beading-menu" onclick={() => beading.board?.zoomIn()} aria-label="Zoom in" use:tip={'Zoom in'} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2"><SearchPlus /></button>
                <button data-help-for="beading-menu" onclick={() => beading.board?.zoomOut()} aria-label="Zoom out" use:tip={'Zoom out'} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2"><SearchMinus /></button>
                <button data-help-for="beading-menu" onclick={() => beading.board?.fit()} aria-label="Show every bead" use:tip={'Show every bead'} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2"><Fullscreen /></button>
            </div>
        {/if}
    {:else}
    <!-- the finder: a search field over the text, which then shows only the paragraphs found -->
    {#if !doc.noText && !doc.help}
        <button
            onclick={() => (doc.finderOpen ? doc.closeFinder() : (doc.finderOpen = true))}
            data-help-for="finder"
            data-toggle
            aria-label="Finder"
            aria-pressed={doc.finderOpen}
            use:tip={'Finder'}
            class="inline-flex items-center justify-center rounded-md p-1 text-dark {doc.finderOpen ? 'bg-taupe3' : 'hover:bg-taupe2'}"
        >
            <FileSearch />
        </button>
    {/if}
    <!-- with no text open there is nothing to load into: the Seed a text button starts one (a blank text, wiped clean, is still open) -->
    <!-- loading puts text into the open one, so not while commenting -->
    {#if !doc.noText || doc.blank}
    <button
        onclick={load.open}
        data-help-for="load-text"
        aria-label="Load text"
        aria-disabled={!authed || commenting || doc.publicized}
        use:tip={!authed ? 'Load text (sign in first)' : doc.publicized ? "Load text (this text can't be changed)" : commenting ? "Load text (the text can't be changed while commenting)" : 'Load text'}
        class="inline-flex items-center justify-center rounded-md p-1 text-dark {authed && !commenting && !doc.publicized ? 'hover:bg-taupe2' : 'cursor-not-allowed opacity-60'}"
    >
        <ArrowOutDownCircleHalf />
    </button>
    {/if}

    <button
        onclick={() => (edits.mapOpen = true)}
        data-help-for="map"
        aria-label="Map"
        use:tip={'Map'}
        class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2"
    >
        {#if editing}<CompassTool />{:else}<MapIcon />{/if}
    </button>

    <!-- View: a dropdown. The button shows the view's icon (wiping across when it changes); a click lists every view to choose from, and choosing one closes the list -->
    <button
        onclick={() => (settings.viewsOpen = !settings.viewsOpen)}
        data-help-for="views stringing beading-interface view-linear view-hierarchical view-cascading view-tree view-raw view-hexadic view-triadic view-tetradic"
        aria-label="View: {viewName(view)}"
        aria-haspopup="listbox"
        aria-expanded={settings.viewsOpen}
        use:tip={`${viewName(view)} view`}
        class="inline-grid items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {settings.viewsOpen ? 'bg-taupe3' : ''}"
    >
        {#key view}
            <span in:wipeIn out:wipeOut class="inline-flex [grid-area:1/1]">{@render viewIcon(view)}</span>
        {/key}
    </button>
    {#if settings.viewsOpen}
        <div transition:slide={{ duration: 200 }} class="flex flex-col items-center gap-1 py-1" role="listbox" aria-label="Views">
            {#each VIEWS.filter((x) => x !== 'characters' || doc.characters.length) as v (v)}
                <button data-help-for="views view-{v}" onclick={() => settings.chooseView(v)} role="option" aria-selected={view === v} aria-label={viewName(v)} use:tip={`${viewName(v)} view`} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {view === v ? 'bg-taupe3' : ''}">{@render viewIcon(v)}</button>
            {/each}
        </div>
    {/if}

    {#if view === 'linear'}
        <!-- Linear settings: the zoom (not while reading), a vertical slider (smallest at the bottom, a tick for every step) revealed by its icon -->
        <div class="{mode !== 'reading' || settings.tocOpen ? 'submenu' : ''} flex w-full flex-col items-center gap-1 py-1">
            {#if mode !== 'reading'}
            <button data-help-for="view-linear zoom" onclick={() => (settings.zoomOpen = !settings.zoomOpen)} aria-label="Zoom" aria-expanded={settings.zoomOpen} use:tip={'Zoom'} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {settings.zoomOpen ? 'bg-taupe3' : ''}"><Search /></button>
            {#if settings.zoomOpen}
                <div transition:slide={{ duration: 200 }} class="flex items-stretch gap-0.5 py-1">
                    <div aria-hidden="true" class="flex flex-col justify-between py-[7px]">{#each ZOOMS as z (z)}<span class="h-px w-1.5 bg-taupe4"></span>{/each}</div>
                    <input data-help-for="view-linear zoom" type="range" min="0" max={ZOOMS.length - 1} step="1" bind:value={settings.zoomStep} aria-label="Zoom" use:tip={'Zoom'} class="rally-speed" style="height: 5.5rem; --p: {settings.zoomStep / (ZOOMS.length - 1)}{editing ? `; --mode: var(--color-${WRITING_COLOUR})` : ''}" />
                </div>
            {/if}
            {/if}
            <!-- the table of contents, to the left of the text -->
            <button data-help-for="view-linear table-of-contents" onclick={() => (settings.tocOpen = !settings.tocOpen)} data-toggle aria-label="Table of contents" aria-pressed={settings.tocOpen} use:tip={settings.tocOpen ? 'Hide the table of contents' : 'Show the table of contents'} class="inline-flex items-center justify-center rounded-md p-1 text-dark {settings.tocOpen ? 'bg-taupe3' : 'raised shadow-sm hover:bg-taupe2'}"><ListUl /></button>
        </div>
    {/if}

    {#if view === 'tree'}
        <!-- Tree settings: the layout, its icon showing; a click lists them all to choose from (choosing one closes the list) -->
        <div class="submenu flex w-full flex-col items-center gap-1 py-1">
            <button data-help-for="view-tree tree-layout" onclick={() => (settings.treeLayoutsOpen = !settings.treeLayoutsOpen)} aria-label="Layout: {treeName}" aria-expanded={settings.treeLayoutsOpen} use:tip={`Layout: ${treeName}`} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {settings.treeLayoutsOpen ? 'bg-taupe3' : ''}">{@render layoutIcon(settings.treeLayout)}</button>
            {#if settings.treeLayoutsOpen}
                <div transition:slide={{ duration: 200 }} class="flex flex-col items-center gap-1 py-1" role="radiogroup" aria-label="Tree layout">
                    {#each TREE_LAYOUTS as [layout, name] (layout)}
                        <button data-help-for="view-tree tree-layout" onclick={() => ((settings.treeLayout = layout), (settings.treeLayoutsOpen = false))} role="radio" aria-checked={settings.treeLayout === layout} aria-label={name} use:tip={name} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {settings.treeLayout === layout ? 'bg-taupe3' : ''}">{@render layoutIcon(layout)}</button>
                    {/each}
                </div>
            {/if}
        </div>
    {/if}

    {#if view === 'characters'}
        <!-- Characters settings: the subview (waterfall or stage), and for the waterfall the order of its columns and whether its bubbles are packed upward -->
        <div class="submenu flex w-full flex-col items-center gap-1 py-1">
            <button data-help-for="view-characters" onclick={() => (settings.characterSubviewsOpen = !settings.characterSubviewsOpen)} aria-label="Subview: {characterSubviewName}" aria-expanded={settings.characterSubviewsOpen} use:tip={`Subview: ${characterSubviewName}`} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {settings.characterSubviewsOpen ? 'bg-taupe3' : ''}">{@render subviewIcon(settings.characterSubview)}</button>
            {#if settings.characterSubviewsOpen}
                <div transition:slide={{ duration: 200 }} class="flex flex-col items-center gap-1 py-1" role="radiogroup" aria-label="Characters subview">
                    {#each CHARACTER_SUBVIEWS as [sub, name] (sub)}
                        <button data-help-for="view-characters" onclick={() => ((settings.characterSubview = sub), (settings.characterSubviewsOpen = false))} role="radio" aria-checked={settings.characterSubview === sub} aria-label={name} use:tip={name} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {settings.characterSubview === sub ? 'bg-taupe3' : ''}">{@render subviewIcon(sub)}</button>
                    {/each}
                </div>
            {/if}
            {#if settings.characterSubview === 'waterfall'}
                <!-- the order of the columns, one button: as the characters first speak (the clock), or the most prominent first -->
                <button data-help-for="view-characters" onclick={() => (settings.characterSort = settings.characterSort === 'appearance' ? 'prominence' : 'appearance')} data-toggle aria-label={characterSortTip} use:tip={characterSortTip} class="inline-flex items-center justify-center rounded-md p-1 text-dark raised shadow-sm hover:bg-taupe2">{#if settings.characterSort === 'appearance'}<Clock />{:else}<ArrowDownWideNarrow />{/if}</button>
                <button data-help-for="view-characters" onclick={() => (settings.waterfallCompact = !settings.waterfallCompact)} data-toggle aria-label="Compact" aria-pressed={settings.waterfallCompact} use:tip={settings.waterfallCompact ? 'Spread the bubbles out in sequence' : 'Compact: no gaps, the bubbles pushed upward'} class="inline-flex items-center justify-center rounded-md p-1 text-dark {settings.waterfallCompact ? 'bg-taupe3' : 'raised shadow-sm hover:bg-taupe2'}"><ArrowToTop /></button>
            {/if}
        </div>
    {/if}

    {#if view === 'raw'}
        <!-- Raw settings: the subview, md or json -->
        <div class="submenu flex w-full flex-col items-center gap-1 py-1">
            <div class="flex flex-col items-center gap-1" role="radiogroup" aria-label="Raw format">
                {#each RAW_FORMATS as f (f)}
                    <button data-help-for="view-raw raw-format" onclick={() => (settings.rawFormat = f)} role="radio" aria-checked={settings.rawFormat === f} aria-label={f === 'md' ? 'Markdown' : 'JSON'} use:tip={f === 'md' ? 'Markdown' : 'JSON'} class="inline-flex size-6 items-center justify-center rounded-md text-dark hover:bg-taupe2 {settings.rawFormat === f ? 'bg-taupe3' : ''}">
                        {#if f === 'md'}<span aria-hidden="true" class="text-sm leading-none font-bold">md</span>{:else}<BracketCurly />{/if}
                    </button>
                {/each}
            </div>
            <!-- the table of contents, to the left of the text (the same setting as the linear view's) -->
            <button data-help-for="view-raw table-of-contents" onclick={() => (settings.tocOpen = !settings.tocOpen)} data-toggle aria-label="Table of contents" aria-pressed={settings.tocOpen} use:tip={settings.tocOpen ? 'Hide the table of contents' : 'Show the table of contents'} class="inline-flex items-center justify-center rounded-md p-1 text-dark {settings.tocOpen ? 'bg-taupe3' : 'raised shadow-sm hover:bg-taupe2'}"><ListUl /></button>
        </div>
    {/if}

    {#if view === 'cascading'}
        <!-- View-particular settings: shown under the view button, only in this view -->
        <div class="submenu flex w-full flex-col items-center gap-1 py-1">
            <button
                onclick={() => (settings.exploded = !settings.exploded)}
        data-help-for="view-cascading"
                data-toggle
                aria-label={settings.exploded ? 'Unexplode' : 'Explode'}
                aria-pressed={settings.exploded}
                use:tip={settings.exploded ? 'Unexplode' : 'Explode'}
                class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 {settings.exploded ? 'bg-taupe3' : ''}"
            >
                {#if settings.exploded}<Explosion />{:else}<Bomb />{/if}
            </button>
        </div>
    {/if}

    {#if view === 'rally' && mode !== 'commenting'}
        <RallyMenu {monocle} />
    {/if}
    {/if}

    <button
        onclick={settings.cycleMode}
        data-help-for="modes mode-reading mode-writing mode-commenting"
        data-toggle
        aria-label="Mode"
        use:tip={!authed ? 'Reading mode (sign in to edit)' : doc.noText ? 'Writing mode (no text is loaded)' : `${mode[0].toUpperCase() + mode.slice(1)} mode`}
        aria-disabled={settings.modeLocked}
        class="inline-grid items-center justify-center rounded-md p-1 text-dark {settings.modeLocked ? 'cursor-not-allowed opacity-60' : 'hover:bg-taupe2'}"
    >
        {#key mode}
            <span in:wipeIn out:wipeOut class="inline-flex [grid-area:1/1]">
                {#if mode === 'writing'}<Rename />{:else if mode === 'commenting'}<QuoteRightAlt />{:else}<BookOpen />{/if}
            </span>
        {/key}
    </button>

    {#if mode === 'reading' && authed && doc.id}
        <!-- Reading settings (every view): start the text again, its reading progress back to nothing -->
        <div class="submenu flex w-full flex-col items-center gap-1 py-1">
            <button data-help-for="mode-reading revert-progress fog" onclick={settings.revertProgress} disabled={!settings.hasProgress} aria-label="Revert reading progress" use:tip={settings.hasProgress ? 'Revert reading progress' : 'Revert reading progress (no progress to revert)'} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 disabled:opacity-30 disabled:hover:bg-transparent"><ArrowSLeft /></button>
        </div>
    {/if}

    {#if editing && craft === 'stringing'}
        <!-- Writing helpers: shown under the mode button, only in writing mode -->
        <div class="submenu flex w-full flex-col items-center gap-1 py-1">
            <button data-help-for="mode-writing undo-redo" onclick={doc.undo} disabled={!doc.history.canUndo} aria-label="Undo" use:tip={doc.history.canUndo ? 'Undo' : 'Undo (nothing to undo)'} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 disabled:opacity-30 disabled:hover:bg-transparent"><Undo /></button>
            <button data-help-for="mode-writing undo-redo" onclick={doc.redo} disabled={!doc.history.canRedo} aria-label="Redo" use:tip={doc.history.canRedo ? 'Redo' : 'Redo (nothing to redo)'} class="inline-flex items-center justify-center rounded-md p-1 text-dark hover:bg-taupe2 disabled:opacity-30 disabled:hover:bg-transparent"><Redo /></button>
        </div>
    {/if}
    {#if craft === 'stringing' && view !== 'rally' && authed && !doc.help}
        <ReferenceMenu {monocle} />
    {/if}
    {#if craft === 'stringing' && view !== 'rally'}
        <AppearanceMenu {monocle} />
    {/if}
    {#if doc.characters.length}
        <!-- a multivocal text: the characters who speak in it, in a modal of bubbles -->
        <div class="flex w-full flex-col items-center gap-1 py-1">
            <button onclick={() => (settings.charactersOpen = true)} data-toggle aria-label="Characters" aria-haspopup="dialog" use:tip={doc.only.length ? `Characters: showing ${doc.only.length} only` : 'Characters'} class="inline-flex items-center justify-center rounded-md p-1 text-dark {doc.only.length ? 'bg-taupe3' : 'raised shadow-sm hover:bg-taupe2'}"><ChessPawn /></button>
        </div>
    {/if}
</nav>
