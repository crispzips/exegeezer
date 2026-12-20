/**
 * Which paragraphs of the open text are locked (see server/paragraphs.js), and the lock/unlock toggle the writing menus
 * share. Locking by a paragraph's only author takes effect at once; with several authors it asks the others, and the
 * paragraph shows as locked once they agree (when the text is next loaded).
 */
export class ParagraphLocks {
	/** paragraph id → whether the user may unlock it @type {Record<string, boolean>} */
	locked = $state.raw({});
	/** @type {() => string | null} */
	#textId;
	/** @type {(message: string) => void} */
	#notify;

	/** @param {() => string | null} textId the open text's id @param {(message: string) => void} notify */
	constructor(textId, notify) {
		this.#textId = textId;
		this.#notify = notify;
	}

	/** Take the locks a loaded text came with. @param {{ id: string, mine: boolean }[] | undefined} list */
	set(list) {
		this.locked = Object.fromEntries((list ?? []).map((l) => [l.id, l.mine]));
	}

	/** @param {string} id */
	is = (id) => Object.hasOwn(this.locked, id);

	/** Lock a paragraph that is unlocked, unlock one that is locked. @param {string} id */
	toggle = async (id) => {
		const text = this.#textId();
		if (!text) return;
		const unlocking = this.is(id);
		let res;
		try {
			res = await fetch(`/api/texts/${text}/paragraphs/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: unlocking ? 'unlock' : 'lock' }) });
		} catch {
			return this.#notify("Couldn't reach the server.");
		}
		const body = await res.json().catch(() => null);
		if (!res.ok) return this.#notify(body?.message ?? "That didn't work.");
		if (unlocking) {
			const { [id]: _gone, ...rest } = this.locked;
			this.locked = rest;
		} else if (body?.done) this.locked = { ...this.locked, [id]: true };
		else this.#notify(body?.message ?? 'Asked.');
	};
}
