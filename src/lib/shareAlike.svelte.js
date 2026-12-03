import { bringingIn, CONFLICT_MESSAGE } from '#lib/licenses.js';

/**
 * The ShareAlike notice (`ShareAlikeDialog`, mounted once in the root layout): before works under a ShareAlike licence
 * come into a text that does not yet carry it, the user is told that the text will, and why, and may go back.
 */
class ShareAlikeNotice {
	/** what is being asked: the licence the text will take and the works that demand it, or that the two conflict
	 * @type {{ license: import('#lib/licenses.js').ShareAlike | null, works: string[], conflict: boolean, answer: (yes: boolean) => void } | null} */
	request = $state(null);

	/**
	 * Whether the works may come in: true straight away when the text's licence doesn't change; otherwise the user's answer.
	 * @param {Record<string, string>[] | null | undefined} had the text's imported details ([] for a new text)
	 * @param {Record<string, string>[] | null | undefined} add those of what is coming in
	 * @returns {Promise<boolean>}
	 */
	agree(had, add) {
		const { license, newly, conflict } = bringingIn(had, add);
		if (!conflict && !newly) return Promise.resolve(true);
		const works = [...new Set((add ?? []).filter((d) => d.license).map((d) => d.title || d.source))];
		this.request?.answer(false);
		return new Promise((resolve) => {
			this.request = { license, works, conflict, answer: resolve };
		});
	}

	/** @param {boolean} yes */
	answer(yes) {
		const r = this.request;
		this.request = null;
		r?.answer(yes);
	}
}

export const shareAlike = new ShareAlikeNotice();
export { CONFLICT_MESSAGE };

/**
 * A text's imported details, read from its head ([] when they can't be read).
 * @param {string | null | undefined} id
 * @returns {Promise<Record<string, string>[]>}
 */
export async function detailsOf(id) {
	if (!id) return [];
	try {
		const res = await fetch(`/api/texts/${id}/head`);
		return res.ok ? ((await res.json())?.importedDetails ?? []) : [];
	} catch {
		return [];
	}
}
