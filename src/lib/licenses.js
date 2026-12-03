/**
 * Share-alike licences, and the licence a text must carry because of what has been brought into it.
 *
 * A text's imported details (one entry per work brought in: see server/texts.js) say each work's licence. A work under
 * a Creative Commons ShareAlike licence may be adapted only if the adaptation is offered under the same licence, so a
 * text holding such a work's words takes that licence, and keeps it: the details are never taken off a text, and so
 * neither is the licence. Forks and copies carry the details, and with them the licence.
 *
 * Every ShareAlike version (1.0 to 4.0) lets an adaptation use a later version of the same licence, so 4.0 is what is
 * carried. Attribution-ShareAlike and Attribution-NonCommercial-ShareAlike each demand themselves, so one text can't
 * hold both: bringing in the second is refused.
 */

/** @typedef {{ id: 'by-sa' | 'by-nc-sa', name: string, url: string }} ShareAlike */

/** @type {Record<ShareAlike['id'], ShareAlike>} */
export const SHARE_ALIKE = {
	'by-sa': { id: 'by-sa', name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
	'by-nc-sa': { id: 'by-nc-sa', name: 'CC BY-NC-SA 4.0', url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/' }
};

/**
 * The ShareAlike licence one imported-details entry is under, if any. Read from its licence field, which is a
 * licence's name or address ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-nc-sa/4.0"). A public-domain work
 * is not (Wikisource says its transcriptions are CC BY-SA, but a faithful copy of a public-domain text adds nothing to
 * license).
 * @param {Record<string, string> | null | undefined} entry
 * @returns {ShareAlike | null}
 */
export function shareAlikeOf(entry) {
	const license = String(entry?.license ?? '').toLowerCase();
	if (!license || /public[\s-]*domain/.test(license)) return null;
	const words = license.replace(/[_\s/-]+/g, ' ');
	if (/\bby nc sa\b|noncommercial ?sharealike|non commercial share ?alike/.test(words)) return SHARE_ALIKE['by-nc-sa'];
	if (/\bby sa\b|attribution ?sharealike|attribution share ?alike/.test(words)) return SHARE_ALIKE['by-sa'];
	return null;
}

/**
 * The ShareAlike licence a text with these imported details must carry: null when none, `conflict` when it holds works
 * under two that can't be combined.
 * @param {Record<string, string>[] | null | undefined} details
 * @returns {{ license: ShareAlike | null, conflict: boolean, works: Record<string, string>[] }} `works`: the entries that demand it
 */
export function textLicense(details) {
	const works = (details ?? []).filter((d) => shareAlikeOf(d));
	const ids = new Set(works.map((d) => /** @type {ShareAlike} */ (shareAlikeOf(d)).id));
	if (ids.size > 1) return { license: null, conflict: true, works };
	const [id] = ids;
	return { license: id ? SHARE_ALIKE[id] : null, conflict: false, works };
}

/**
 * What bringing works into a text does to its licence.
 * @param {Record<string, string>[] | null | undefined} had the text's imported details
 * @param {Record<string, string>[] | null | undefined} add those of what is brought in
 * @returns {{ license: ShareAlike | null, newly: boolean, conflict: boolean }} `license`: what the text will carry; `newly`: it
 * did not carry it before (so the user is to be told); `conflict`: the two can't be combined, so it is refused
 */
export function bringingIn(had, add) {
	const before = textLicense(had);
	const after = textLicense([...(had ?? []), ...(add ?? [])]);
	if (after.conflict) return { license: null, newly: false, conflict: true };
	return { license: after.license, newly: !!after.license && before.license?.id !== after.license.id, conflict: false };
}

/** Why a text can't hold works under both ShareAlike licences, as the user is told. */
export const CONFLICT_MESSAGE =
	'This text already carries one ShareAlike licence, and what you are bringing in is under the other (CC BY-SA and CC BY-NC-SA). Each licence demands that adaptations carry it and no other, so no text can carry both. Bring it into a different text.';
