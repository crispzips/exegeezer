/**
 * Whether a string is an ordinary web address (http or https), so it is safe to use as a link or a picture.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isWebAddress(value) {
	if (typeof value !== 'string') return false;
	try {
		return ['http:', 'https:'].includes(new URL(value).protocol);
	} catch {
		return false;
	}
}
