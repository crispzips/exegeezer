import { shareAlike, detailsOf } from '#lib/shareAlike.svelte.js';

/**
 * Changes to a beadwork, and the windows open over its board. Each change goes to the server as it is made, which
 * answers with the beadwork as it then is: there is no autosave and no undo.
 */
export class Beading {
    /** the empty place a choice of bead is open for, and where on the page the choice hangs from
     * @type {{ q: number, r: number, x: number, y: number } | null} */
    chooser = $state.raw(null);
    /** the empty place a text is being chosen for @type {{ q: number, r: number } | null} */
    picking = $state.raw(null);
    /** the empty place a paragraph is being loaded for @type {{ q: number, r: number } | null} */
    loadingAt = $state.raw(null);
    /** the paragraph bead whose window is open (`fresh`: just made, so it goes again if left empty)
     * @type {{ id: string, fresh?: boolean } | null} */
    beadRequest = $state.raw(null);
    /** the linkage whose window is open @type {{ id: string } | null} */
    linkRequest = $state.raw(null);
    /** the shared side whose choice of direction is open, by its two beads' ids @type {string | null} */
    linking = $state.raw(null);
    /** whether the map is open */
    mapOpen = $state(false);
    /** the board on the page, for the menu's zoom buttons and for going to a bead from the map
     * @type {{ zoomIn: () => void, zoomOut: () => void, fit: () => void, show: (id: string) => void } | undefined} */
    board = $state.raw();

    /** @param {import('./monocle.svelte.js').Monocle} monocle */
    constructor(monocle) {
        this.monocle = monocle;
        // windows belong to the text they were opened on
        $effect(() => {
            void this.monocle.doc.id;
            this.chooser = this.picking = this.loadingAt = this.beadRequest = this.linkRequest = this.linking = null;
            this.mapOpen = false;
        });
    }

    /** whether the beadwork can be changed now */
    get writing() {
        return this.monocle.settings.editing && !this.monocle.doc.publicized;
    }

    /**
     * Ask the server for a change, one at a time, and show the beadwork as it answers.
     * @param {string} path under the open text's address @param {'GET' | 'POST' | 'PATCH' | 'DELETE'} method @param {unknown} [body]
     * @returns {Promise<boolean>} whether it was done
     */
    send = (path, method, body) => {
        const { doc, tabs } = this.monocle;
        const id = doc.id;
        if (!id) return Promise.resolve(false);
        const done = doc.queue.then(async () => {
            try {
                const res = await fetch(`/api/texts/${id}${path}`, { method, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
                const answer = await res.json().catch(() => null);
                if (!res.ok) throw new Error(answer?.message ?? `${res.status}`);
                if (doc.id === id) {
                    doc.beads = answer.beads;
                    doc.linkages = answer.linkages;
                    doc.regions = answer.regions;
                }
                return true;
            } catch (err) {
                console.warn('Could not change the beadwork', err);
                tabs.notify(`Not saved. ${err instanceof Error ? err.message : ''}`);
                await this.reload(id);
                return false;
            }
        });
        doc.queue = done.then(() => {});
        return done;
    };

    /** Read the beadwork again (after a refused change, or a change of tags). @param {string | null} [id] */
    reload = async (id = this.monocle.doc.id) => {
        const { doc } = this.monocle;
        if (!id) return;
        try {
            const res = await fetch(`/api/texts/${id}`);
            if (!res.ok) throw new Error(`${res.status}`);
            const text = await res.json();
            if (doc.id !== id) return;
            doc.beads = text.beads ?? [];
            doc.linkages = text.linkages ?? [];
            doc.regions = text.regions ?? [];
            doc.publicized = !!text.publicized;
        } catch (err) {
            console.warn('Could not read the beadwork again', err);
        }
    };

    /** @param {string} id */
    bead = (id) => this.monocle.doc.beads.find((b) => b.id === id);

    /** @param {{ q: number, r: number }} place */
    beadAt = ({ q, r }) => this.monocle.doc.beads.find((b) => b.q === q && b.r === r);

    /** A new paragraph at an empty place, opened to be written. @param {{ q: number, r: number }} place */
    addParagraph = async ({ q, r }) => {
        this.chooser = null;
        if (!(await this.send('/beads', 'POST', { q, r }))) return;
        const made = this.beadAt({ q, r });
        if (made) this.beadRequest = { id: made.id, fresh: true };
    };

    /** A copy of another text's paragraph at an empty place.
     * @param {{ q: number, r: number }} place @param {{ textId: string, paragraphId: string }} from */
    addLoaded = async ({ q, r }, from) => {
        // a paragraph of a ShareAlike work gives its licence to the beadwork (see licenses.js): the user is told first
        const [had, add] = await Promise.all([detailsOf(this.monocle.doc.id), detailsOf(from.textId)]);
        if (!(await shareAlike.agree(had, add))) return;
        return this.send('/beads', 'POST', { q, r, from });
    };

    /** A text bubble at an empty place. @param {{ q: number, r: number }} place @param {string} textId */
    addText = ({ q, r }, textId) => this.send('/beads', 'POST', { q, r, textId });

    /** @param {string} id @param {{ text?: string, title?: string, description?: string }} words */
    editBead = (id, words) => this.send(`/beads/${id}`, 'PATCH', words);

    /**
     * Read a bead: closing its window in reading mode is a visit, which unlocks and unshrouds the beads that depend on it (see locks.js
     * and fog.js). Writing is not reading, so makes none.
     * @param {string} id
     */
    visit = (id) => {
        const b = this.bead(id);
        if (this.writing || !b || b.visited || b.kind === 'locked' || b.kind === 'shrouded' || b.kind === 'withheld') return;
        return this.send(`/beads/${id}/visit`, 'POST');
    };

    /** the linkages a bead is one end of @param {string} id */
    linkagesOf = (id) => this.monocle.doc.linkages.filter((l) => l.a === id || l.b === id);

    /** Move a bead to an empty place, asking first if that breaks linkages. @param {string} id @param {{ q: number, r: number }} place */
    move = (id, { q, r }) => {
        const bead = this.bead(id);
        if (!bead || this.beadAt({ q, r })) return;
        const go = () => {
            // shown there at once; the server's answer settles it
            this.monocle.doc.beads = this.monocle.doc.beads.map((b) => (b.id === id ? { ...b, q, r } : b));
            this.monocle.doc.linkages = this.monocle.doc.linkages.filter((l) => l.a !== id && l.b !== id);
            this.send(`/beads/${id}`, 'PATCH', { q, r });
        };
        const n = this.linkagesOf(id).length;
        if (!n) return go();
        this.monocle.doc.deleteRequest = {
            title: 'Move this bead?',
            message: `Moving it breaks its ${n === 1 ? 'linkage' : `${n} linkages`}, with any title, description and tags. This cannot be undone.`,
            confirm: 'Move bead',
            run: go
        };
    };

    /** Remove a bead, once confirmed. @param {string} id */
    requestRemove = (id) => {
        const bead = this.bead(id);
        if (!bead) return;
        const n = this.linkagesOf(id).length;
        const broken = n ? ` Its ${n === 1 ? 'linkage goes' : `${n} linkages go`} with it.` : '';
        this.monocle.doc.deleteRequest = {
            title: 'Remove this bead?',
            message: `${bead.kind === 'paragraph' ? 'The paragraph is deleted.' : 'The text bubble is removed; the text it stands for stays.'}${broken} This cannot be undone.`,
            confirm: 'Remove bead',
            run: () => {
                this.beadRequest = null;
                this.send(`/beads/${id}`, 'DELETE');
            }
        };
    };

    /** Link two neighbors in a direction (told from `a`) and open the linkage; one there already is just opened.
     * @param {string} a @param {string} b @param {string} direction */
    link = async (a, b, direction) => {
        this.linking = null;
        const between = () => this.monocle.doc.linkages.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
        if (!between()) {
            if (!(await this.send('/linkages', 'POST', { a, b, direction }))) return;
        }
        const made = between();
        if (made) this.linkRequest = { id: made.id };
    };

    /** @param {string} id @param {{ title?: string, description?: string, direction?: string }} next */
    editLinkage = (id, next) => this.send(`/linkages/${id}`, 'PATCH', next);

    /** @param {string} id */
    requestUnlink = (id) => {
        const l = this.monocle.doc.linkages.find((x) => x.id === id);
        if (!l) return;
        const go = () => {
            this.linkRequest = null;
            this.send(`/linkages/${id}`, 'DELETE');
        };
        // a bare linkage holds nothing to lose
        if (!l.title && !l.description && !l.tags.length && l.direction === 'none') return go();
        this.monocle.doc.deleteRequest = {
            title: 'Break this linkage?',
            message: 'Its title, description, tags and direction are deleted. The beads stay neighbors. This cannot be undone.',
            confirm: 'Break linkage',
            run: go
        };
    };

    /** A new, empty region, its colour picked for it. Answers with its id (null if it couldn't be made). */
    addRegion = async () => {
        const { doc } = this.monocle;
        const had = new Set(doc.regions.map((g) => g.id));
        if (!(await this.send('/regions', 'POST', {}))) return null;
        return doc.regions.find((g) => !had.has(g.id))?.id ?? null;
    };

    /** Change a region (a null colour has one picked); shown at once, and settled by the server's answer.
     * @param {string} id @param {{ title?: string, description?: string, color?: string | null }} next */
    editRegion = (id, next) => {
        const { doc } = this.monocle;
        doc.regions = doc.regions.map((g) => (g.id === id ? { ...g, ...next } : g));
        return this.send(`/regions/${id}`, 'PATCH', next);
    };

    /** Put a bead in a region, or take it out if it is there. @param {string} id @param {string} beadId */
    toggleInRegion = (id, beadId) => {
        const { doc } = this.monocle;
        const region = doc.regions.find((g) => g.id === id);
        if (!region) return;
        const had = region.beads.includes(beadId);
        const beads = had ? region.beads.filter((b) => b !== beadId) : [...region.beads, beadId];
        doc.regions = doc.regions.map((g) => (g.id === id ? { ...g, beads } : g));
        return this.send(`/regions/${id}`, 'PATCH', had ? { remove: [beadId] } : { add: [beadId] });
    };

    /** Delete a region, asking first if it holds anything to lose. @param {string} id */
    requestRemoveRegion = (id) => {
        const region = this.monocle.doc.regions.find((g) => g.id === id);
        if (!region) return;
        const go = () => this.send(`/regions/${id}`, 'DELETE');
        if (!region.title && !region.description && !region.beads.length) return go();
        this.monocle.doc.deleteRequest = {
            title: 'Delete this region?',
            message: 'Its title, description and colour are deleted. Its beads stay. This cannot be undone.',
            confirm: 'Delete region',
            run: go
        };
    };

    /** Open the text a bubble stands for, in a new Superscript tab (or its own, if it is open already).
     * @param {string} textId */
    openText = (textId) => {
        this.beadRequest = null;
        this.monocle.tabs.openText(textId);
    };
}
