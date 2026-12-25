import { onMount } from 'svelte';
import { emphasis } from '#lib/emphasis.svelte.js';
import { reference, restore as restoreReference, stored as storedReference } from '#lib/reference.svelte.js';
import { READ_WPM, SIZES, DEFAULT_SIZE } from '#lib/utilities/rallyChunks.js';
import { TREE_LAYOUTS } from '#lib/utilities/treeLayouts.js';

/** @typedef {'linear' | 'hierarchical' | 'cascading' | 'tree' | 'raw' | 'characters' | 'rally'} View */
/** the characters view's subviews: the waterfall (a column of bubbles for each speaker), or the stage (the play a paragraph at a time) @typedef {'waterfall' | 'stage'} CharacterSubview */
/** raw view's subviews: the text as Markdown, or as JSON
 * @typedef {'md' | 'json'} RawFormat */
/** @typedef {'reading' | 'writing' | 'commenting'} Mode */
/** the interface for a kind of text: stringing for linear texts, beading for non-linear ones
 * @typedef {'stringing' | 'beading'} Craft */

/** stringing's views. Rally is left out for now (its parts remain, to come back as a game of its own).
 * @type {View[]} */
// (the cascading view is hidden for now: its code stays, and a saved choice of it falls back to the default view; put 'cascading' back after 'hierarchical' to show it again)
export const VIEWS = ['linear', 'hierarchical', 'tree', 'raw', 'characters'];
/** how the characters' columns are ordered: as they first speak, or the most prominent (most paragraphs) first
 * @typedef {'appearance' | 'prominence'} CharacterSort */
/** @type {CharacterSort[]} */
export const CHARACTER_SORTS = ['appearance', 'prominence'];
/** the characters view's subviews, in the order the menu lists them, with their names (the view is offered only for a text that has characters)
 * @type {[CharacterSubview, string][]} */
export const CHARACTER_SUBVIEWS = [['waterfall', 'Waterfall'], ['stage', 'Stage']];
/** raw view's subviews, in the order the menu lists them
 * @type {RawFormat[]} */
export const RAW_FORMATS = ['md', 'json'];
/** reading (default), editing or commenting (the toggle's order)
 * @type {Mode[]} */
const MODES = ['reading', 'writing', 'commenting'];
/** the linear view's zoom steps */
export const ZOOMS = [0.75, 0.875, 1, 1.25, 1.5, 2];
// ---- Remembered across refreshes and visits to other pages: the view, the mode and each view's settings ----
const REMEMBER = 'exegeezer.editor';

/** The view, the mode and each view's settings, and remembering them. */
export class Settings {
    /** @type {View} */
    view = $state('linear');
    /** @type {Mode} */
    mode = $state('reading');
    /** the mode the user chose (the mode itself is also forced by having no text or no sign-in, which is not their choice)
     * @type {Mode} */
    chosenMode = $state('reading');
    /** set once the saved settings have been read, so the defaults are not saved over them */
    restored = $state(false);
    /** cascading view only: every section open at once, zoomed all the way out, colours only */
    exploded = $state(false);
    /** whether the menu's list of views is showing */
    viewsOpen = $state(false);
    /** tree view only: which d3 layout draws the text's hierarchy, and whether the menu's list of layouts is showing
     * @type {import('#lib/utilities/treeLayouts.js').TreeLayout} */
    treeLayout = $state('cluster');
    treeLayoutsOpen = $state(false);
    /** raw view only: which subview shows
     * @type {RawFormat} */
    rawFormat = $state('md');
    /** characters view only: which subview shows, whether the menu's list of subviews is showing, and (waterfall) whether the bubbles are packed upward with no gaps
     * @type {CharacterSubview} */
    characterSubview = $state('waterfall');
    characterSubviewsOpen = $state(false);
    waterfallCompact = $state(false);
    /** characters view: how the columns are ordered
     * @type {CharacterSort} */
    characterSort = $state('appearance');
    /** linear view only: whether the comments are to the left of the text */
    commentsLeft = $state(false);
    /** linear view only: whether the table of contents (the text's headers) shows to the left of the text */
    tocOpen = $state(true);
    /** linear view only: the text's zoom (a step of ZOOMS) and whether its slider is showing */
    zoomStep = $state(2);
    zoomOpen = $state(false);
    /** whether the modal of the text's characters is open */
    charactersOpen = $state(false);
    // rally view's settings: text size step and speed tick (unlabelled; ranges set in rallyChunks.js)
    rallySize = $state(DEFAULT_SIZE);
    rallySpeed = $state(6);
    /** the menu's rally text size and speed sliders: each is revealed by its icon */
    sizeOpen = $state(false);
    speedOpen = $state(false);

    /** the interface an empty tab offers (an open text decides for itself)
     * @type {Craft} */
    emptyCraft = $state('stringing');
    /** which interface is showing: the open text's own, or what an empty tab is set to */
    craft = $derived.by(() => {
        const { doc } = this.monocle;
        if (doc.tessellation) return /** @type {Craft} */ ('beading');
        return !this.monocle.authed || doc.id || doc.items.length ? /** @type {Craft} */ ('stringing') : this.emptyCraft;
    });
    beading = $derived(this.craft === 'beading');
    /** whether the text can be changed (writing mode) */
    editing = $derived(this.mode === 'writing');
    commenting = $derived(this.mode === 'commenting');
    /** the mode button is locked when there is no text (editing only) or nobody is signed in (reading only) */
    modeLocked = $derived(this.monocle.doc.noText || !this.monocle.authed || this.monocle.doc.help);

    /** whether the reader has any reading progress in the open text to revert (a stringed text keeps none yet) */
    hasProgress = $derived(this.beading && this.monocle.doc.beads.some((b) => b.visited));

    /** @param {import('./monocle.svelte.js').Monocle} monocle */
    constructor(monocle) {
        this.monocle = monocle;

        // nothing loaded: the app can only be in writing mode (so there is a way to start a text)
        $effect(() => {
            if (this.monocle.doc.noText) this.mode = 'writing';
            else if (!this.monocle.authed || (this.monocle.doc.publicized && this.mode === 'writing')) this.mode = 'reading';
            // commenting on beadwork isn't built yet
            else if ((this.beading || this.monocle.doc.help) && this.mode === 'commenting') this.mode = 'reading';
        });

        onMount(this.restore);

        $effect(() => {
            const settings = { craft: this.emptyCraft, view: this.view, mode: this.chosenMode, exploded: this.exploded, treeLayout: this.treeLayout, rawFormat: this.rawFormat, characterSubview: this.characterSubview, waterfallCompact: this.waterfallCompact, characterSort: this.characterSort, commentsLeft: this.commentsLeft, toc: this.tocOpen, zoom: ZOOMS[this.zoomStep], appearance: this.monocle.appearance.stored(), rallySizeRem: SIZES[this.rallySize], rallySpeed: this.rallySpeed, emphasizeFirst: emphasis.first, reference: storedReference(), weirdness: reference.weirdness };
            if (!this.restored) return;
            try {
                localStorage.setItem(REMEMBER, JSON.stringify(settings));
            } catch {
                // storage is blocked: nothing is remembered
            }
        });
    }

    restore = () => {
        try {
            const saved = JSON.parse(localStorage.getItem(REMEMBER) ?? '{}');
            if (VIEWS.includes(saved.view)) this.view = saved.view;
            if (saved.craft === 'beading' || saved.craft === 'stringing') this.emptyCraft = saved.craft;
            if (MODES.includes(saved.mode)) {
                this.chosenMode = saved.mode;
                if (this.monocle.authed) this.mode = saved.mode;
            }
            if (typeof saved.exploded === 'boolean') this.exploded = saved.exploded;
            if (TREE_LAYOUTS.some(([l]) => l === saved.treeLayout)) this.treeLayout = saved.treeLayout;
            if (RAW_FORMATS.includes(saved.rawFormat)) this.rawFormat = saved.rawFormat;
            if (CHARACTER_SUBVIEWS.some(([v]) => v === saved.characterSubview)) this.characterSubview = saved.characterSubview;
            if (CHARACTER_SORTS.includes(saved.characterSort)) this.characterSort = saved.characterSort;
            if (typeof saved.waterfallCompact === 'boolean') this.waterfallCompact = saved.waterfallCompact;
            if (typeof saved.commentsLeft === 'boolean') this.commentsLeft = saved.commentsLeft;
            if (typeof saved.toc === 'boolean') this.tocOpen = saved.toc;
            const z = ZOOMS.indexOf(saved.zoom);
            this.monocle.appearance.restore(saved.appearance ?? {});
            if (z >= 0) this.zoomStep = z;
            // the size is remembered as rem (not as a step), so changing the scale never moves it; an older step-only setting is dropped
            const found = SIZES.indexOf(saved.rallySizeRem);
            if (found >= 0) this.rallySize = found;
            if (typeof saved.emphasizeFirst === 'boolean') emphasis.first = saved.emphasizeFirst;
            restoreReference(saved.thesaurus === true ? 'thesaurus' : saved.reference); // (the thesaurus's own setting, before there were submodes)
            if (Number.isInteger(saved.weirdness) && saved.weirdness >= 0 && saved.weirdness <= 100) reference.weirdness = saved.weirdness;
            if (Number.isInteger(saved.rallySpeed) && saved.rallySpeed >= 0 && saved.rallySpeed < READ_WPM.length) this.rallySpeed = saved.rallySpeed;
        } catch {
            // no saved settings (or storage is blocked): the defaults stand
        }
        this.restored = true;
    };

    /** Go back to the mode the user chose (a tab being opened). */
    useChosenMode = () => {
        this.mode = MODES.includes(this.chosenMode) ? this.chosenMode : 'reading';
    };

    /** the triple toggle (editing, reading, commenting): each click moves to the next mode */
    cycleMode = () => {
        if (this.modeLocked) return;
        const order = MODES.filter((m) => !(m === 'writing' && this.monocle.doc.publicized) && !(m === 'commenting' && this.beading));
        this.mode = order[(order.indexOf(this.mode) + 1) % order.length];
        this.chosenMode = this.mode;
    };

    /**
     * Reading mode, every view: take the reader's reading progress in the open text back to nothing, once confirmed. A beadwork
     * locks, hides and fogs its beads again; a stringed text keeps no progress yet (meters are to come), so nothing shows.
     */
    revertProgress = () => {
        const { doc, beading, tabs } = this.monocle;
        const id = doc.id;
        if (!id || !this.monocle.authed || !this.hasProgress) return;
        doc.deleteRequest = {
            title: 'Revert your reading progress?',
            message: this.beading
                ? 'This text will forget how far you have read: its beads will hide, lock and fog over again, as they were before you began.'
                : 'This text will forget how far you have read, and you will begin again from the start.',
            confirm: 'Revert progress',
            run: async () => {
                if (this.beading) {
                    await beading.send('/progress', 'DELETE');
                    return;
                }
                try {
                    const res = await fetch(`/api/texts/${id}/progress`, { method: 'DELETE' });
                    if (!res.ok) throw new Error(`${res.status}`);
                } catch (err) {
                    console.warn('Could not revert the reading progress', err);
                    tabs.notify('Not reverted.');
                }
            }
        };
    };

    /** the view chosen from the menu's list (choosing one closes the list) @param {View} view */
    chooseView = (view) => {
        this.view = view;
        this.viewsOpen = false;
    };
}
