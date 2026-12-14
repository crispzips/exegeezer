import { LIMITS } from '#lib/limits.js';

/** The four kinds of attribute, with the words the page shows for each. */
export const KINDS = /** @type {const} */ ({
	fixed: 'Fixed number',
	variable: 'Variable number',
	binary: 'Yes or no',
	text: 'Free form'
});

/**
 * A whole number typed in a field ('' = none).
 * @param {unknown} raw
 * @returns {number | null | undefined} the number, null for none, undefined when it isn't a whole number
 */
export function wholeNumber(raw) {
	const s = String(raw ?? '').trim();
	if (s === '') return null;
	if (!/^-?\d{1,9}$/.test(s)) return undefined;
	return Number(s);
}

/**
 * Checks an attribute as typed in a form.
 * @param {{ name: unknown, description: unknown, kind: unknown, minimum: unknown, maximum: unknown }} input
 * @returns {{ error: string } | { value: { name: string, description: string | null, kind: keyof typeof KINDS, minimum: number | null, maximum: number | null } }}
 */
export function checkAttribute({ name, description, kind, minimum, maximum }) {
	const n = String(name ?? '').trim();
	const d = String(description ?? '').trim();
	if (!n) return { error: 'An attribute needs a name.' };
	if (n.length > LIMITS.name) return { error: `A name can be at most ${LIMITS.name} characters.` };
	if (d.replace(/\r\n/g, '\n').length > LIMITS.attributeDescription) return { error: `A description can be at most ${LIMITS.attributeDescription.toLocaleString('en-US')} characters.` };
	const k = String(kind ?? '');
	if (!Object.hasOwn(KINDS, k)) return { error: 'Choose what kind of attribute it is.' };
	const numeric = k === 'fixed' || k === 'variable';
	const min = numeric ? wholeNumber(minimum) : null;
	const max = numeric ? wholeNumber(maximum) : null;
	if (min === undefined || max === undefined) return { error: 'A minimum or maximum must be a whole number.' };
	if (min !== null && max !== null && min > max) return { error: 'The minimum can be no more than the maximum.' };
	return { value: { name: n, description: d || null, kind: /** @type {keyof typeof KINDS} */ (k), minimum: min, maximum: max } };
}

/**
 * Checks a value typed for a character's attribute, and returns what to keep.
 * @param {{ kind: string, minimum: number | null, maximum: number | null }} attribute
 * @param {{ number?: unknown, maximum?: unknown, flag?: unknown, text?: unknown }} input
 * @returns {{ error: string } | { value: { number: number | null, maximum: number | null, flag: boolean | null, text: string | null } }}
 */
export function checkValue(attribute, input) {
	const none = { number: null, maximum: null, flag: null, text: null };
	if (attribute.kind === 'binary') return { value: { ...none, flag: input.flag === true || input.flag === '1' || input.flag === 'on' } };
	if (attribute.kind === 'text') {
		const t = String(input.text ?? '').trim();
		if (t.replace(/\r\n/g, '\n').length > LIMITS.attributeText) return { error: `A value can be at most ${LIMITS.attributeText.toLocaleString('en-US')} characters.` };
		return { value: { ...none, text: t || null } };
	}
	const number = wholeNumber(input.number);
	if (number === undefined) return { error: 'Enter a whole number.' };
	let max = null;
	if (attribute.kind === 'variable') {
		max = wholeNumber(input.maximum);
		if (max === undefined) return { error: 'The maximum must be a whole number.' };
		// a character's own maximum is kept within the attribute's limits, and its current value within its maximum
		if (max !== null && attribute.maximum !== null && max > attribute.maximum) return { error: `The maximum can be at most ${attribute.maximum}.` };
	}
	if (number !== null) {
		if (attribute.minimum !== null && number < attribute.minimum) return { error: `The value can be at least ${attribute.minimum}.` };
		const top = max ?? attribute.maximum;
		if (top !== null && number > top) return { error: `The value can be at most ${top}.` };
	}
	return { value: { ...none, number, maximum: max } };
}
