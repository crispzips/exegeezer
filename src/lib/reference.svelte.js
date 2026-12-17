/**
 * Reference submodes: helps for looking words up, each a toggle under the mode button, within reading, writing or commenting mode.
 * One is on at a time (or none). The choice is remembered with the settings and carries across modes; in a mode that doesn't offer
 * it, nothing happens.
 */

/** @typedef {'thesaurus' | 'dictionary' | 'wikipedia' | 'archaic' | 'glossary'} Submode */

/** every submode, in the order the menu lists them @type {Submode[]} */
export const SUBMODES = ['thesaurus', 'dictionary', 'wikipedia', 'archaic', 'glossary'];

/** the submodes a mode offers: all of them while reading, the thesaurus and dictionary while writing or commenting
 * @param {string} mode @returns {Submode[]} */
export const submodesOf = (mode) => (mode === 'reading' ? SUBMODES : SUBMODES.slice(0, 2));

export const reference = $state({ sub: /** @type {Submode | null} */ (null) });

/** Turn a submode on (turning off any other), or off if it is on. @param {Submode} sub */
export function toggleSubmode(sub) {
	reference.sub = reference.sub === sub ? null : sub;
}
