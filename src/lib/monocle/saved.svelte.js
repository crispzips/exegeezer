import { sameItems } from '#lib/utilities/itemChanges.js';

/**
 * What the database holds of a text, as far as the page knows: the next save sends what differs from it. It stays with
 * the text's tab, so a save still on its way finishes with its own text, whatever the page shows by then.
 */
export class Saved {
    /** the text has been changed somewhere else since the page read it: nothing more of it is saved until it is read again */
    stale = $state(false);
    /** a save that was sent and never answered, so the database may or may not have it
     * @type {{ body: string, items: import('#lib/utilities/itemChanges.js').Item[], details: number } | null} */
    unanswered = null;

    /**
     * @param {string | null} [id] null for a text not saved yet
     * @param {number} [version] the version the database had
     * @param {import('#lib/utilities/itemChanges.js').Item[]} [items] the list it had, as `toItems` makes it
     */
    constructor(id = null, version = 0, items = []) {
        this.id = id;
        this.version = version;
        this.items = items;
    }

    /** Whether the database may not have this list. @param {import('#lib/utilities/itemChanges.js').Item[]} items */
    lacks(items) {
        return this.unanswered !== null || !sameItems(this.items, items);
    }
}
