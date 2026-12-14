// The year a text was published, as far as its import's details say: the first four-digit year (1000 to the next year) in their
// `published` note, such as "Standard Ebooks edition of 2018". Nothing when the note names none, or the text has no such note.

/**
 * @param {unknown} details a text's imported details: a list of details, each a record of strings (or none)
 * @returns {number | null}
 */
export function publicationYear(details) {
	const first = Array.isArray(details) ? details[0] : undefined;
	const note = first && typeof first === 'object' ? /** @type {Record<string, unknown>} */ (first).published : undefined;
	if (typeof note !== 'string') return null;
	const year = /\b(\d{4})\b/.exec(note);
	const n = year ? Number(year[1]) : NaN;
	return n >= 1000 && n <= new Date().getFullYear() + 1 ? n : null;
}
