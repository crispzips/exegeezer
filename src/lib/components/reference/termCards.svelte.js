/**
 * The card that hovering a marked word shows, shared by the marking submodes (see TermMarks): each puts in its part of it, so that a word
 * more than one of them marks (a Wikipedia article that is also a rare word) has one card with every part, in the order of the submodes.
 */

/** @typedef {{ order: number, data: any, render: import('svelte').Snippet<[any]>, x: number, y: number, below: boolean }} Part */

export const cards = $state({ /** @type {Record<string, Part>} */ parts: {} });

/** the functions that put each submode's part away, for when the pointer leaves the card @type {Set<() => void>} */
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- not shown from
const closers = new Set();

/** @param {string} id @param {Part} part */
export const setPart = (id, part) => void (cards.parts[id] = part);

/** @param {string} id */
export function dropPart(id) {
	delete cards.parts[id];
}

/** @param {() => void} close @returns {() => void} */
export function onClose(close) {
	closers.add(close);
	return () => closers.delete(close);
}

export const closeAll = () => closers.forEach((close) => close());
