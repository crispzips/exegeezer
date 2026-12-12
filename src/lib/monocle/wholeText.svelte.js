import { isPermanent } from '#lib/textStatus.js';
import { shareAlike, detailsOf } from '#lib/shareAlike.svelte.js';

/** The whole-text menu in the title bar: about, settings, fork, delete, wipe clean and repressing. */
export class WholeText {
    /** @type {{ id: string } | null} */
    settingsRequest = $state(null);
    /** the text whose head is showing @type {{ id: string } | null} */
    headRequest = $state(null);

    /** @param {import('./monocle.svelte.js').Monocle} monocle */
    constructor(monocle) {
        this.monocle = monocle;
    }

    openSettings = () => {
        this.settingsRequest = { id: /** @type {string} */ (this.monocle.doc.id) };
    };

    openHead = () => {
        this.headRequest = { id: /** @type {string} */ (this.monocle.doc.id) };
    };

    /** whether the open text is a publication or a palimpsest: it can't be deleted or wiped */
    get permanent() {
        return isPermanent(this.monocle.doc.standing);
    }

    /** Read the open text again after something about it has changed; if it may no longer be read, its tab closes. */
    refresh = async () => {
        const { doc, tabs } = this.monocle;
        const id = doc.id;
        if (!id) return;
        doc.save(); // (does nothing for a text that can't be changed)
        await doc.queue;
        // its commentaries follow it: tabs holding them are read again
        for (const t of tabs.list) if (t.textId !== id) tabs.deload(t.textId ?? undefined);
        try {
            await doc.showSaved(id);
        } catch (err) {
            if (/** @type {any} */ (err).status === 404) this.unload();
            else console.warn('Could not reload the text', err);
        }
    };

    /** Claim the text being previewed (found in an outside library): it becomes an ordinary draft of the user's. */
    claim = async () => {
        const { doc } = this.monocle;
        const id = doc.id;
        if (!id) return;
        try {
            const res = await fetch(`/api/texts/${id}/claim`, { method: 'POST' });
            if (!res.ok) throw new Error(`${res.status}`);
            await doc.showSaved(id);
        } catch (err) {
            console.warn('Could not claim the text', err);
            alert('Could not claim the text. It may have been thrown away already.');
        }
    };

    /** Fork the text (COPYOF--<name>) and show the fork in place of the original. */
    fork = async () => {
        const { doc } = this.monocle;
        const id = doc.id;
        if (!id) return;
        // a fork carries the text's licence (see licenses.js)
        if (!(await shareAlike.agree([], await detailsOf(id)))) return;
        try {
            await doc.queue; // let any save in flight finish first
            const res = await fetch(`/api/texts/${id}/fork`, { method: 'POST' });
            if (!res.ok) throw new Error(`${res.status}`);
            await doc.showSaved((await res.json()).id);
        } catch (err) {
            console.warn('Could not fork the text', err);
            alert('Could not fork the text.');
        }
    };

    /** The text in the active tab is gone (burned): its tab closes. */
    unload = () => {
        const { tabs } = this.monocle;
        if (tabs.activeKey) tabs.remove(tabs.activeKey);
    };

    /** After a wipe: the same text stays loaded (title, authors, settings), with no content. It is read again, for its
     * new version. @param {string} id the text wiped */
    blank = async (id) => {
        const { doc, seeding, tabs } = this.monocle;
        if (doc.id !== id) return tabs.deload(id);
        seeding.step = 'idle';
        try {
            await doc.showSaved(id);
        } catch (err) {
            console.warn('Could not reload the text', err);
            tabs.notify('Wiped, but the text could not be loaded again.');
        }
    };

    /**
     * Ask the server for something others may have a say in.
     * @param {string} url @param {'DELETE' | 'POST'} method @param {string} what @param {() => void | Promise<void>} after
     * what the page shows once it has been done @param {unknown} [body]
     */
    run = async (url, method, what, after, body) => {
        const { doc, tabs } = this.monocle;
        let answer;
        try {
            await doc.queue; // let any save in flight finish first
            const res = await fetch(url, { method, ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
            answer = await res.json().catch(() => null);
            if (!res.ok) throw new Error(answer?.message ?? `Could not ${what}.`);
        } catch (err) {
            console.warn(`Could not ${what}`, err);
            alert(err instanceof Error ? err.message : `Could not ${what}.`);
            return;
        }
        // it waits for others: nothing on the page changes yet
        if (answer?.done === false) return tabs.notify(answer.message);
        await after();
    };

    /** @param {'delete' | 'wipe'} kind */
    request = (kind) => {
        const { doc } = this.monocle;
        const id = doc.id;
        if (!id) return;
        const name = doc.title.trim() ? `"${doc.title}"` : 'this text';
        const proposing = doc.standing.access === 'editor';
        doc.deleteRequest =
            kind === 'delete'
                ? {
                      title: proposing ? 'Propose deleting this text?' : 'Delete this whole text?',
                      message: `Deleting ${name} destroys everything of it: its words, its details and every commentary on it. This cannot be undone.${proposing ? ' It happens only if its authors agree.' : ''}`,
                      confirm: proposing ? 'Propose deleting' : 'Delete text',
                      run: () => this.run(`/api/texts/${id}`, 'DELETE', 'delete the text', this.unload)
                  }
                : {
                      title: 'Wipe this text clean?',
                      message: `This permanently erases all of the content of ${name}. The text itself and its settings stay, as a blank slate. This cannot be undone.`,
                      confirm: 'Wipe clean',
                      run: () => this.run(`/api/texts/${id}/wipe`, 'POST', 'wipe the text', () => this.blank(id))
                  };
    };

    /**
     * Recant, derecant, burn, renounce or undo a renunciation, after confirmation.
     * @param {'recant' | 'derecant' | 'burn' | 'renounce' | 'unrenounce'} action
     * @param {{ title: string, visibility: string, productionStatus: string, me: { access: string, coAuthored: boolean } }} head
     * @param {{ id: string, name: string }} [persona] whose renunciation it is
     * @param {boolean} [extreme]
     */
    repress = (action, head, persona, extreme = false) => {
        const { doc } = this.monocle;
        const id = doc.id;
        if (!id) return;
        const name = `"${head.title}"`;
        const others = head.me.access === 'editor' ? ' It happens only if every author agrees.' : head.me.coAuthored ? ' It happens once every author agrees.' : '';
        const as = persona?.name ?? '';
        // a text held as a bead can be repressed without ever having been published, or while private
        const shown = head.visibility === 'public';
        const kept = shown ? 'Its details and commentaries stay public' : 'Its details and commentaries are kept';
        const bead = 'Where it is a bead, a ghost bead stays in its place.';
        const words = {
            recant: ['Recant this text?', `The words of ${name} will be hidden from all but its authors and editors. ${kept}, it can't be edited, and it can be derecanted. ${bead}${others}`, 'Recant'],
            derecant: ['Derecant this text?', `${name} will be as it was before it was recanted, its words shown again to whoever could read them.${others}`, 'Derecant'],
            burn: ['Burn this text?', `The words of ${name}, with its headings and paragraph titles and descriptions, will be deleted forever. ${kept}. ${bead} This cannot be undone.${others}`, 'Burn'],
            renounce: extreme
                ? ['Renounce with extreme prejudice?', `${as} will stop being an author of ${name}, for good: this can never be undone. The renunciation stays on record.`, 'Renounce for good']
                : ['Renounce authorship?', `${as} will stop being an author of ${name}. The renunciation stays on record, and you can undo it.`, 'Renounce'],
            unrenounce: ['Undo this renunciation?', `${as} will be an author of ${name} again.`, 'Undo renunciation']
        };
        const [title, message, confirm] = words[action];
        doc.deleteRequest = {
            title,
            message,
            confirm,
            run: () => this.run(`/api/texts/${id}/repress`, 'POST', 'do that', this.refresh, { action, ...(persona ? { personaId: persona.id } : {}), ...(action === 'renounce' ? { extreme } : {}) })
        };
    };
}
