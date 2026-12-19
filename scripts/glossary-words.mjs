// Builds src/lib/server/glossaryWords.json: one master list of the headwords of three old public-domain glossaries, duplicates merged.
//   O = Onions, A Shakespeare Glossary (1911), the djvu.txt of https://archive.org/details/shakespearegloss00oniouoft
//   T = Trench, A Select Glossary of English Words Used Formerly in Senses Different from Their Present (7th ed., rev. Mayhew, 1890), Gutenberg #70210 plain text
//   M = Mayhew, A Select Glossary of Bible and Prayer Book Words and Phrases (1890), the OCR text from HathiTrust / distantreader.org
// Only the headwords are kept (Onions died in 1965, so his wording may still be in copyright outside the US); Trench's and Mayhew's
// old glosses are not needed. The OCR of Onions and Mayhew is noisy, so each headword list is cut to the longest run that is in alphabetical
// order, which throws out nearly all the misreadings.
//   M2 = the Wisconsin copy of Mayhew (HathiTrust wu.89094586476, Google's OCR), read beside the UC copy: a Mayhew headword is kept when both
//   copies have it, when the other copy has it as an upper-case word anywhere, or when Webster's 1934 dictionary knows it.
//   node scripts/glossary-words.mjs onions.txt trench.txt mayhew-uc.txt mayhew-wisconsin.txt
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = new URL('../src/lib/server/glossaryWords.json', import.meta.url);
const [onionsFile, trenchFile, mayhewFile, mayhew2File] = process.argv.slice(2);
if (!mayhew2File) throw new Error('Give the paths of the Onions, Trench, Mayhew (UC) and Mayhew (Wisconsin) text files');
const read = (/** @type {string} */ f) => readFileSync(f, 'utf8').replace(/\r/g, '');

/** the longest run of words, kept in their order, that never goes back in the alphabet (a patience sort with a back-pointer) */
function alphabetical(/** @type {string[]} */ list) {
	/** @type {number[]} */ const tails = [];
	const prev = new Array(list.length).fill(-1);
	list.forEach((w, i) => {
		let lo = 0;
		let hi = tails.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (list[tails[mid]] <= w) lo = mid + 1;
			else hi = mid;
		}
		tails[lo] = i;
		prev[i] = lo ? tails[lo - 1] : -1;
	});
	const kept = [];
	for (let i = tails.at(-1) ?? -1; i >= 0; i = prev[i]) kept.push(list[i]);
	return kept.reverse();
}

/** a plausible headword once cleaned: letters, with inner hyphens or apostrophes, at least three letters */
const clean = (/** @type {string} */ w) => {
	const word = w.toLowerCase().replace(/^[-'’]+|[-'’]+$/g, '').replace(/’/g, "'");
	return /^[a-z]+(?:['-][a-z]+)*$/.test(word) && word.replace(/[^a-z]/g, '').length >= 3 ? word : '';
};

// Onions: "abase:  to lower ...", a lower-case headword at the start of a line followed by a colon (OCR puts a space before it at times)
const onions = alphabetical(
	[...read(onionsFile).matchAll(/^([a-z][a-z'-]+) ?:/gm)].map((m) => clean(m[1])).filter(Boolean)
);

// Trench: "=ABANDON.= Now only used ...", every entry is opened this way (with a "[" before it at times; a few have several words: "=ARK, ARKS.=")
const trench = [];
for (const m of read(trenchFile).matchAll(/^\[?=([A-Z][^=\n]*?)\.?=/gm)) {
	for (const part of m[1].split(/,|\bor\b/)) {
		const w = clean(part.trim().replace(/\.$/, ''));
		if (w) trench.push(w);
	}
}

// Mayhew: "ADO (M.E. at do, to do). Mark 5.", an upper-case headword at the start of a line; the page headers ("BIBLE GLOSSARY") are dropped
const header = new Set(['bible', 'glossary', 'prayer', 'book', 'words', 'phrases', 'also', 'the', 'and']);
const mayhewHeads = (/** @type {string} */ text) =>
	alphabetical(
		[...text.matchAll(/^ ?((?:[A-Z][A-Z'-]{2,})(?: [A-Z][A-Z'-]{2,})?)(?= |$)/gm)]
			.map((m) => clean(m[1].toLowerCase().split(' ')[0]))
			.filter((w) => w && !header.has(w))
	);
const upper = (/** @type {string} */ text) => new Set([...text.matchAll(/[A-Z][A-Z'-]{2,}/g)].map((m) => m[0].toLowerCase()));
const webster = new Set(readFileSync('/usr/share/dict/words', 'utf8').toLowerCase().split('\n'));
const [ucText, wuText] = [read(mayhewFile), read(mayhew2File)];
const [ucHeads, wuHeads] = [new Set(mayhewHeads(ucText)), new Set(mayhewHeads(wuText))];
const [ucUpper, wuUpper] = [upper(ucText), upper(wuText)];
const mayhew = [...new Set([...ucHeads, ...wuHeads])]
	.filter((w) => (ucHeads.has(w) && wuHeads.has(w)) || (ucHeads.has(w) ? wuUpper : ucUpper).has(w) || (webster.has(w) && w.length >= 4))
	.sort();

/** @type {Map<string, Set<string>>} word to the glossaries that have it */
const all = new Map();
for (const [src, list] of [['O', onions], ['T', trench], ['M', mayhew]]) {
	for (const w of list) {
		const set = all.get(w) ?? new Set();
		if (!all.has(w)) all.set(w, set);
		set.add(/** @type {string} */ (src));
	}
}
const words = Object.fromEntries([...all].sort(([a], [b]) => (a < b ? -1 : 1)).map(([w, s]) => [w, [...s].sort().join('')]));
// A word read from only one of the two noisy scans, and found neither in Webster's 1934 dictionary (macOS /usr/share/dict/words) nor in the
// Wiktionary-built archaic list nor in either of the other two glossaries, is most likely a misreading of the scan: listed as "unchecked".
const known = new Set(webster);
for (const w of Object.keys(JSON.parse(readFileSync(new URL('../src/lib/server/archaicWords.json', import.meta.url), 'utf8')).words)) known.add(w.toLowerCase());
const unchecked = Object.keys(words).filter((w) => !known.has(w) && !known.has(w.replace(/'(?:d|s|st|ds)$/, '')) && !/[TM]/.test(words[w]) && words[w] !== 'MO');
writeFileSync(OUT, JSON.stringify({ words, unchecked }));
console.log(`${unchecked.length} unchecked`);
const n = (/** @type {string[]} */ l) => new Set(l).size;
console.log(`Onions ${n(onions)}, Trench ${n(trench)}, Mayhew ${n(mayhew)}; master list ${all.size} words`);
