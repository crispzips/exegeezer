import { replaceState } from '$app/navigation';
import { History } from '#lib/utilities/history.svelte.js';
import { withoutMatter, matterSections } from '#lib/utilities/matter.js';
import { bundleDangling } from '#lib/utilities/typedSections.js';
import { toItems } from './items.js';
import { Saved } from './saved.svelte.js';
import { diffItems, sameItems } from '#lib/utilities/itemChanges.js';
import { PUBLIC_MEMORY_MESSAGE } from '#lib/textStatus.js';
import { unshrouded } from '#lib/fog.js';
import { onlyCharacters } from '#lib/utilities/characterFilter.js';
import { findParagraphs, parseQuery } from '#lib/utilities/finder.js';
import { ParagraphLocks } from './paragraphLocks.svelte.js';

/**
 * What the user is to the open text and where it stands. A new text is its writer's private draft.
 * @typedef {{ access: 'author' | 'editor' | 'reader', type: string, productionStatus: string, visibility: string,
 *   canComment: boolean, repressible: boolean, held: boolean, lockedIds: string[] }} Standing
 */
/** @returns {Standing} */
export const newStanding = () => ({ access: 'author', type: 'original', productionStatus: 'draft', visibility: 'private', canComment: true, repressible: false, held: false, lockedIds: [] });

// ---- The open text is remembered, so a refresh (or coming back by the menu) returns to it ----
const REMEMBER_TEXT = 'exegeezer.text';
export function rememberedText() {
    try {
        return localStorage.getItem(REMEMBER_TEXT);
    } catch {
        return null;
    }
}

/** Fetch a saved text from the database. @param {string} id */
export async function fetchSaved(id) {
    const res = await fetch(`/api/texts/${id}`);
    if (!res.ok) throw Object.assign(new Error(`${res.status}`), { status: res.status });
    return res.json();
}

/** The text the page shows (the active tab's), its undo history, and saving it: the main text lives in the database. */
export class TextDocument {
    /** The main text shown in the main pane
     * @type {{ id: string, originalIndex: number, text: string, level: number }[]} */
    items = $state([]);
    /** one step per edit; kept for the whole session (not reset by changing mode)
     * @type {History<any>} */
    history = $state.raw(new History());
    /** id of the saved text the main pane shows (null until it has been saved once)
     * @type {string | null} */
    id = $state(null);
    title = $state('Untitled');
    /** the names the loaded text is by (empty: none shown)
     * @type {string[]} */
    authors = $state([]);
    /** the characters who appear in the text, with how many paragraphs each speaks (a multivocal text has some)
     * @type {{ id: string, name: string, story: string | null, speeches: number }[]} */
    characters = $state([]);
    /** 'private' | 'public', chosen in the new-text dialog before a text is first saved */
    visibility = '';
    /** the loaded text's words can't be changed by this user (it is locked, or isn't theirs), so there is no writing mode */
    publicized = $state(false);
    standing = $state.raw(newStanding());
    /** which paragraphs are locked, and the toggle for it */
    locks = new ParagraphLocks(() => this.id, (/** @type {string} */ m) => this.notify(m));
    /** the open text is the documentation (the Help tab): read-only, and always read in the linear view when it is opened */
    help = $state(false);
    /** how the loaded text is tessellated, if it is a beadwork (a non-linear text); null for a linear one
     * @type {import('#lib/tiling.js').Tessellation | null} */
    tessellation = $state(null);
    /** the beadwork's fog: 'none', 'fog' or 'heavy' (see fog.js) */
    fog = $state('none');
    /** whether the beadwork is being read rather than written, set by the monocle (editors then see it as a naive reader would) */
    reading = () => false;
    /** every bead, linkage and region as the server sent them: for authors and editors, with each bead's lock
     * @type {import('#lib/server/beadwork.js').Bead[]} */
    wholeBeads = $state.raw([]);
    /** @type {import('#lib/server/beadwork.js').Linkage[]} */
    wholeLinkages = $state.raw([]);
    /** @type {import('#lib/server/beadwork.js').Region[]} */
    wholeRegions = $state.raw([]);
    /** the ids of the beads a naive reader can't see at all (hidden), and of those they see only as locked, when the beadwork
     * is being read by someone who sees its locks (an author or editor); nothing is withheld in writing mode or from other readers */
    #unseen = $derived.by(() => {
        const hidden = new Set(), shut = new Set(), fogged = new Set();
        if (this.reading()) {
            for (const b of this.wholeBeads) if (b.lock && b.lock !== 'open') (b.lock === 'hidden' ? hidden : shut).add(b.id);
            // (the fog clears as it does for a reader: from the initial beads, and what has been read, which is shown as `visited`)
            if (this.tessellation && this.fog !== 'none') {
                const clear = unshrouded(this.tessellation, /** @type {import('#lib/fog.js').Fog} */ (this.fog), this.wholeBeads.map((b) => ({ id: b.id, q: b.q, r: b.r, initial: !!b.initial })), this.wholeLinkages, this.wholeBeads.filter((b) => b.visited).map((b) => b.id));
                for (const b of this.wholeBeads) if (!clear.has(b.id) && !hidden.has(b.id)) fogged.add(b.id);
            }
        }
        for (const id of fogged) shut.add(id);
        return { hidden, shut, fogged };
    });
    /** a beadwork's beads and the linkages between them (a beadwork has no `items`); in reading mode a locked bead is only
     * a place, and a hidden one is not there
     * @type {import('#lib/server/beadwork.js').Bead[]} */
    get beads() {
        const { hidden, shut, fogged } = this.#unseen;
        if (!hidden.size && !shut.size) return this.wholeBeads;
        return this.wholeBeads.filter((b) => !hidden.has(b.id)).map((b) => (shut.has(b.id) ? { id: b.id, q: b.q, r: b.r, kind: fogged.has(b.id) ? 'shrouded' : 'locked' } : b));
    }
    set beads(v) { this.wholeBeads = v; }
    /** @type {import('#lib/server/beadwork.js').Linkage[]} */
    get linkages() {
        const { hidden, shut } = this.#unseen;
        if (!hidden.size && !shut.size) return this.wholeLinkages;
        return this.wholeLinkages
            .filter((l) => !hidden.has(l.a) && !hidden.has(l.b))
            .map((l) => (shut.has(l.a) || shut.has(l.b) ? { ...l, title: '', description: '', direction: 'none', tags: [] } : l));
    }
    set linkages(v) { this.wholeLinkages = v; }
    /** the beadwork's regions: named, coloured groups of its beads
     * @type {import('#lib/server/beadwork.js').Region[]} */
    get regions() {
        const { hidden, shut } = this.#unseen;
        if (!hidden.size && !shut.size) return this.wholeRegions;
        return this.wholeRegions.map((g) => ({ ...g, beads: g.beads.filter((id) => !hidden.has(id) && !shut.has(id)) }));
    }
    set regions(v) { this.wholeRegions = v; }
    /** the loaded text's default rally type (null: it has none yet, so the rally's setup is offered) */
    rallyStyle = $state(/** @type {string | null} */ (null));
    /** whether the main text is Markdown, so the linear view renders it */
    markdown = $state(false);
    /** imported details waiting to be saved with the main text (the next autosave sends them)
     * @type {Record<string, string>[]} */
    pendingDetails = $state([]);
    /** @type {{ title: string, run: (v: { title: string, visibility: string }) => void } | null} */
    newTextRequest = $state(null);
    /** something waiting to be confirmed before it is deleted
     * @type {{ title: string, message: string, confirm: string, run: () => void } | null} */
    deleteRequest = $state(null);
    /** autosave starts once the saved text (if any) has been loaded */
    ready = $state(false);
    /** the paragraph or section last focused or clicked in any view (or by a minimap): every view opens centred on it
     * @type {string | null} */
    focusId = $state(null);
    /** a just-injected empty paragraph the view should start editing at once (its body field, or a section's title), or null
     * @type {string | null} */
    startEditId = $state(null);
    /** what the database holds of the open text */
    saved = $state.raw(new Saved());
    /** saves run one after another */
    queue = Promise.resolve();

    /** the text as the views show it: front and back matter stay in the data but are never drawn or compared */
    shown = $derived(withoutMatter(this.items));
    /** the characters the views are filtered to (chosen in the characters window; none: everything shows)
     * @type {string[]} */
    only = $state([]);
    /** whether the finder is open, and what is searched for in it (see finder.js) */
    finderOpen = $state(false);
    query = $state('');
    search = $derived(parseQuery(this.finderOpen ? this.query : ''));
    /** what the views draw: `shown`, or only the chosen characters' paragraphs and, of those, the ones the finder finds; while
     * either filters, nothing is written into it */
    filtered = $derived(findParagraphs(onlyCharacters(this.shown, this.only), this.search.test, this.markdown));
    filtering = $derived(this.only.length > 0 || !!this.search.test);
    /** front and back matter, kept apart: the linear and hierarchical views offer them collapsed */
    matter = $derived(matterSections(this.items));
    /** nothing loaded */
    noText = $derived(this.ready && !this.tessellation && this.items.length === 0);
    /** a text is open but has nothing in it (wiped clean): text can still be loaded into it */
    blank = $derived(this.noText && !!this.id);

    /** @param {(message: string) => void} notify shows the user a short message */
    constructor(notify) {
        this.notify = notify;
        $effect(() => {
            const id = this.id;
            if (!id) return;
            try {
                localStorage.setItem(REMEMBER_TEXT, id);
            } catch {
                // storage is blocked: nothing is remembered
            }
        });

        // Save shortly after the text stops changing
        $effect(() => {
            if (!this.ready) return;
            void JSON.stringify(this.items); // depend on every paragraph
            const timer = setTimeout(this.save, 800);
            return () => clearTimeout(timer);
        });
    }

    closeFinder = () => {
        this.finderOpen = false;
        this.query = '';
    };

    /** Replace what the main pane shows with a saved text. @param {string} id */
    showSaved = async (id) => {
        this.apply(await fetchSaved(id));
    };

    /** Make a fetched saved text the one in the main pane. @param {any} text */
    apply = (text) => {
        this.pendingDetails = []; // those belonged to the text that was showing
        if (this.id !== text.id) {
            this.only = [];
            this.closeFinder();
        }
        this.id = text.id;
        this.tessellation = text.tessellation ?? null;
        this.fog = text.fog ?? 'none';
        this.beads = text.beads ?? [];
        this.linkages = text.linkages ?? [];
        this.regions = text.regions ?? [];
        this.markdown = text.items.some((/** @type {any} */ p) => p.level > 0);
        this.title = text.title;
        this.rallyStyle = text.rallyStyle ?? null;
        this.publicized = !!text.publicized;
        this.standing = { access: text.access, type: text.type, productionStatus: text.productionStatus, visibility: text.visibility, canComment: text.canComment, repressible: text.repressible, held: !!text.held, lockedIds: text.lockedIds };
        this.locks.set(text.locks);
        this.authors = text.authors ?? [];
        this.characters = text.characters ?? [];
        this.items = bundleDangling(text.items.map((/** @type {any} */ p, /** @type {number} */ i) => ({ ...p, originalIndex: i }))); // (dangling paragraphs go into a paragraph bundle; that is saved with the next change)
        this.saved = new Saved(text.id, text.version, toItems(text.items));
        this.history = new History();
        this.focusId = null;
        this.startEditId = null;
        replaceState(`/exejeeze?text=${text.id}`, {});
    };

    /** Save the main text: create it the first time, send what has changed afterwards. */
    save = () => {
        const saved = this.saved;
        // (beadwork is saved bead by bead, as it is changed)
        if (this.publicized || this.tessellation || saved.stale) return;
        const items = toItems($state.snapshot(this.items));
        if (!saved.lacks(items) || (!items.length && !this.id)) return;
        if (!this.id && !this.visibility) {
            // a new text: ask for its name and visibility first, then save
            if (!this.newTextRequest) {
                this.newTextRequest = {
                    title: this.title,
                    run: ({ title, visibility }) => {
                        this.title = title;
                        this.visibility = visibility;
                        this.save();
                    }
                };
            }
            return;
        }
        const { title, visibility } = this;
        this.queue = this.queue.then(async () => {
            try {
                if (saved.id) await this.sendChanges(saved, items);
                else await this.create(saved, items, title, visibility);
            } catch (err) {
                console.warn('Could not save the text', err);
            }
        });
    };

    /** the imported details waiting to go with a save of this text (none while the page shows another) @param {Saved} saved */
    detailsFor = (saved) => (this.saved === saved ? $state.snapshot(this.pendingDetails) : []);

    /** @param {Saved} saved @param {ReturnType<typeof toItems>} items @param {string} title @param {string} visibility */
    create = async (saved, items, title, visibility) => {
        const details = this.detailsFor(saved);
        const res = await fetch('/api/texts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title, visibility, items, importedDetails: details }) });
        if (!res.ok) return this.refused(saved, res);
        const { id, version } = await res.json();
        Object.assign(saved, { id, version, items });
        if (this.saved !== saved) return;
        this.pendingDetails = this.pendingDetails.slice(details.length); // saved with the text
        this.id = id;
        replaceState(`/exejeeze?text=${id}`, {}); // so a refresh stays on it
        await this.meetCharacters(saved, items);
    };

    /** A save may bring characters the page hasn't met (those found in an import): read them from the saved text.
     * @param {Saved} saved @param {ReturnType<typeof toItems>} items */
    meetCharacters = async (saved, items) => {
        const known = new Set(this.characters.map((c) => c.id));
        if (!items.some((i) => i.characterId && !known.has(i.characterId))) return;
        const text = await fetchSaved(/** @type {string} */ (saved.id));
        if (this.saved === saved) this.characters = text.characters ?? [];
    };

    /** Send the database what it lacks of the list. @param {Saved} saved @param {ReturnType<typeof toItems>} items */
    sendChanges = async (saved, items) => {
        if (saved.stale) return;
        // a save that was never answered goes again as it was (the server knows it if it has it) before anything newer
        if (saved.unanswered) await this.put(saved, saved.unanswered);
        if (sameItems(saved.items, items)) return;
        const details = this.detailsFor(saved);
        const body = JSON.stringify({ base: saved.version, save: crypto.randomUUID(), ...diffItems(saved.items, items), addImportedDetails: details });
        await this.put(saved, { body, items, details: details.length });
        if (this.saved === saved) await this.meetCharacters(saved, items);
    };

    /** @param {Saved} saved @param {NonNullable<Saved['unanswered']>} request */
    put = async (saved, request) => {
        saved.unanswered = request; // until an answer says otherwise
        const res = await fetch(`/api/texts/${saved.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: request.body });
        if ([502, 503, 504].includes(res.status)) throw new Error(`${res.status}`); // no word from the app itself
        if (!res.ok) {
            saved.unanswered = null;
            return this.refused(saved, res);
        }
        const { version } = await res.json();
        Object.assign(saved, { version, items: request.items, unanswered: null });
        if (this.saved === saved) this.pendingDetails = this.pendingDetails.slice(request.details); // saved with the text
    };

    /** The server would not save: say why, or it would look saved. @param {Saved} saved @param {Response} res @returns {Promise<never>} */
    refused = async (saved, res) => {
        if (res.status === 412) saved.stale = true; // the page says so for as long as it is so
        else if ([400, 409, 413].includes(res.status)) {
            const reason = (await res.json().catch(() => null))?.message;
            if (reason) this.notify(`Not saved. ${reason}`);
        }
        throw new Error(`${res.status}`);
    };

    /** Give up the unsaved changes of a text that was changed somewhere else, and read it again, once confirmed. */
    requestReload = () => {
        const id = this.id;
        if (!id) return;
        this.deleteRequest = {
            title: 'Load the saved version?',
            message: 'The saved text replaces the one on the page. Your unsaved changes will be lost.',
            confirm: 'Load saved version',
            run: async () => {
                try {
                    const text = await fetchSaved(id);
                    if (this.id === id) this.apply(text);
                } catch (err) {
                    console.warn('Could not load the text', err);
                    this.notify('Could not load the saved version.');
                }
            }
        };
    };

    /**
     * Apply an edit to the main text, remembering the text it replaces. (Paragraphs need not be inside sections:
     * a text may begin with paragraphs, or have no sections at all.)
     * @param {any[]} next
     * @returns {boolean} whether the edit was applied
     */
    commit = (next) => {
        if (this.standing.lockedIds.length) {
            const after = new Map(next.map((p) => [p.id, p]));
            const changed = /** @type {any[]} */ (this.items).some((p) => {
                if (!this.standing.lockedIds.includes(p.id)) return false;
                const q = after.get(p.id);
                return !q || q.text !== p.text || (q.title ?? '') !== (p.title ?? '') || (q.description ?? '') !== (p.description ?? '');
            });
            if (changed) {
                alert(PUBLIC_MEMORY_MESSAGE);
                return false;
            }
        }
        this.history.record(this.items);
        this.items = next;
        return true;
    };

    undo = () => {
        const prev = this.history.undo(this.items);
        if (prev) this.items = prev;
    };

    redo = () => {
        const next = this.history.redo(this.items);
        if (next) this.items = next;
    };
}
