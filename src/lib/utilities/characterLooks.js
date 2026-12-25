import { CHARACTER_HUES, characterHues } from './characterHues.js';
import { isWebAddress } from './webAddress.js';
import { initialsOf } from './stageDirections.js';

/**
 * How each character of a text is drawn: a colour, initials and perhaps a picture. A text's writers may set any of the three
 * (`character_text`); what is not set takes the default (the theme hue dealt by prominence, the initials of the name, no picture).
 */

export const MAX_INITIALS = 4;
export const MAX_IMAGE_URL = 2000;

/** a theme hue's name, or a colour of one's own as #rrggbb @param {unknown} v */
export const isCharacterColor = (v) => typeof v === 'string' && (CHARACTER_HUES.includes(v) || /^#[0-9a-f]{6}$/i.test(v));

/** the CSS colour of a hue's name or a #rrggbb @param {string} color */
export const cssColor = (color) => (color.startsWith('#') ? color : `var(--color-${color})`);

/** what is written on that colour: the theme's ink on its own hues, black or white on another @param {string} color */
export function inkOn(color) {
	if (!color.startsWith('#')) return 'var(--color-on-hue)';
	const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#000000' : '#ffffff';
}

/**
 * What a writer sent for a character's looks, checked: each of the three a value or null (the default).
 * @param {any} body
 * @returns {{ image: string | null, color: string | null, initials: string | null } | null} null when something is not allowed
 */
export function parseLook(body) {
	if (!body || typeof body !== 'object') return null;
	const text = (/** @type {unknown} */ v) => (v === null || v === undefined ? '' : typeof v === 'string' ? v.trim() : null);
	const image = text(body.image);
	const color = text(body.color);
	const initials = text(body.initials);
	if (image === null || color === null || initials === null) return null;
	if (image && (image.length > MAX_IMAGE_URL || !isWebAddress(image))) return null;
	if (color && !isCharacterColor(color)) return null;
	if ([...initials].length > MAX_INITIALS) return null;
	return { image: image || null, color: color || null, initials: initials || null };
}

/**
 * @typedef {{ color: string, background: string, ink: string, initials: string, image: string | null }} Look
 * @param {{ id: string, name: string, speeches: number, image?: string | null, color?: string | null, initials?: string | null }[]} characters
 * @returns {Map<string, Look>} by character id
 */
export function characterLooks(characters) {
	const hues = characterHues(characters);
	const initials = initialsOf(characters);
	return new Map(
		characters.map((c) => {
			const color = c.color || hues.get(c.id) || 'violet';
			return [c.id, { color, background: cssColor(color), ink: inkOn(color), initials: c.initials || initials.get(c.id) || '?', image: c.image || null }];
		})
	);
}
