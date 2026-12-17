import data from './archaicWords.json' with { type: 'json' };

/**
 * The words Wiktionary labels archaic or obsolete in every sense, built by scripts/archaic-words.mjs from the Wiktextract data
 * (https://kaikki.org); Wiktionary's text is CC BY-SA.
 */
const WORDS = new Map(Object.entries(data.words));
/** those that, capitalised, are also names in current use */
const NAMES = new Set(data.names);

/** the long s as s, and a combining macron dropped (a printer's marks, not letters of the word) @param {string} term */
const folded = (term) => term.normalize('NFD').replace(/\u0304/g, '').normalize('NFC').replaceAll('ſ', 's');

/** @param {string} term */
function entryOf(term) {
	const lower = term.toLowerCase();
	const word = WORDS.has(term) ? term : NAMES.has(lower) ? '' : lower;
	const senses = WORDS.get(word);
	return senses && { word, senses };
}

/** A term's entry, or undefined; a term in the printers' long s is looked up as it would be with a plain one. @param {string} term */
export function archaic(term) {
	return entryOf(term) ?? (folded(term) !== term ? entryOf(folded(term)) : undefined);
}

/** a sense that only gives another spelling: "Obsolete typography of unto.", "Archaic spelling of council." */
const SPELLING = /^(?:(?:obsolete|archaic|dated|rare|nonstandard)[ ,]+)*(?:alternative |dialectal |eye dialect )?(?:spelling|typography|form|variant|ſ-form)\s+of\s+(\p{L}[\p{L}'-]*)\s*[.,;:]*\s*$/iu;

/**
 * The modern spelling Wiktionary gives for an archaic word ("vnto" is "unto", "councell" is "council"), or undefined where the word
 * is not one it calls a spelling of another (or its other word is one of its own, as "haue" of "have" is not).
 * @param {string} term
 */
export function modernSpelling(term) {
	const entry = archaic(term);
	if (!entry) return undefined;
	for (const [, , gloss] of entry.senses) {
		const target = SPELLING.exec(gloss)?.[1]?.toLowerCase();
		if (target && target !== entry.word.toLowerCase()) return target;
	}
}
