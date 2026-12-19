/** @typedef {{ word: string, senses: [pos: string, gloss: string][] }} Definition */

/** Synonyms of a word (up to five; none when it can't be asked). @param {string} word @param {AbortSignal} [signal] @returns {Promise<string[]>} */
export async function synonymsOf(word, signal) {
	const res = await fetch(`/api/thesaurus?word=${encodeURIComponent(word)}`, { signal });
	return res.ok ? (await res.json()).words : [];
}

/** A word's definition, or null when there is none. @param {string} word @param {AbortSignal} [signal] @returns {Promise<Definition | null>} */
export async function definitionOf(word, signal) {
	const res = await fetch(`/api/dictionary?word=${encodeURIComponent(word)}`, { signal });
	if (!res.ok) return null;
	const found = await res.json();
	return found.senses.length ? found : null;
}
