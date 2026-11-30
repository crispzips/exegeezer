/**
 * A saved time (ISO) as a date-and-time field holds it, in the reader's own time zone ('' for none).
 * @param {string | null | undefined} iso
 */
export function toLocalInput(iso) {
	if (!iso) return '';
	const at = new Date(iso);
	return new Date(at.getTime() - at.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** What a date-and-time field holds, as a time to save ('' for none, or what isn't one). @param {string} value */
export function fromLocalInput(value) {
	const at = new Date(value);
	return Number.isNaN(at.getTime()) ? '' : at.toISOString();
}
