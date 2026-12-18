/**
 * Reference mode: helps for looking words up, switched on and off as a whole by the Ash button in the menu and, once on, by a toggle for each
 * of its submodes. While reading, any of the submodes may be on together, and all are on at first; the rare words of the text, by how common
 * they are, are always marked then (see weirdness.js), and show what the thesaurus and dictionary say. While writing or commenting only one is on at a time. The choices are remembered with the settings.
 */

import { DEFAULT_WEIRDNESS } from '#lib/utilities/weirdness.js';

/** (the glossary has no toggle: its marking is kept for another use) @typedef {'thesaurus' | 'dictionary' | 'wikipedia' | 'glossary'} Submode */

/** every submode the menu offers, in order @type {Submode[]} */
export const SUBMODES = ['thesaurus', 'dictionary', 'wikipedia'];

/**
 * `on`: Reference mode; `reading`: the submodes on while reading; `writing`: the one on while writing or commenting;
 * `weirdness`: the slider that sets how rare a word must be to be marked while reading, 0 to 100 (see weirdness.js)
 */
export const reference = $state({
	on: false,
	reading: /** @type {Submode[]} */ (['thesaurus', 'dictionary', 'wikipedia']),
	writing: /** @type {Submode | null} */ ('thesaurus'),
	weirdness: DEFAULT_WEIRDNESS
});

/** the submodes that are on in a mode (none while Reference mode is off) @param {string} mode @returns {Submode[]} */
export function active(mode) {
	if (!reference.on) return [];
	return mode === 'reading' ? reference.reading : reference.writing ? [reference.writing] : [];
}

/** whether a submode is on in a mode @param {string} mode @param {Submode} sub */
export const isOn = (mode, sub) => active(mode).includes(sub);

/** Turn a submode on or off in a mode (while writing or commenting, turning one on turns off any other). @param {string} mode @param {Submode} sub */
export function toggleSubmode(mode, sub) {
	if (mode === 'reading') reference.reading = reference.reading.includes(sub) ? reference.reading.filter((s) => s !== sub) : SUBMODES.filter((s) => s === sub || reference.reading.includes(s));
	else reference.writing = reference.writing === sub ? null : sub;
}

/** Turn Reference mode on or off. */
export function toggleReference() {
	reference.on = !reference.on;
}

/** @param {unknown} sub */
const known = (sub) => SUBMODES.includes(/** @type {Submode} */ (sub));

/**
 * What the settings keep: Reference mode, with its submodes for each mode.
 */
export function stored() {
	return { on: reference.on, reading: reference.reading, writing: reference.writing };
}

/** Take back what `stored` gave, or the older setting (a single submode, or none). @param {any} saved */
export function restore(saved) {
	if (saved && typeof saved === 'object') {
		if (typeof saved.on === 'boolean') reference.on = saved.on;
		if (Array.isArray(saved.reading)) reference.reading = SUBMODES.filter((s) => saved.reading.includes(s));
		if (saved.writing === null || known(saved.writing)) reference.writing = saved.writing;
	} else if (known(saved)) {
		// (when there was one submode at a time)
		reference.on = true;
		reference.reading = [saved];
		reference.writing = saved;
	}
}
