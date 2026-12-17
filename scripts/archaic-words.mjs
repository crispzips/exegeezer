// Builds src/lib/server/archaicWords.json, the words Reference mode's Archaic words submode marks: those Wiktionary labels archaic or
// obsolete in the first sense and in at least half of all. Takes a Wiktextract JSONL file, gzipped, from https://kaikki.org/dictionary/rawdata.html (the English-only
// file, or the raw file of all languages, of which only the English entries are read).
//   node scripts/archaic-words.mjs path/to/file.jsonl.gz
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';

const OUT = new URL('../src/lib/server/archaicWords.json', import.meta.url);
/** the most senses kept for a word, and the most characters of each */
const SENSES = 3;
const LONGEST = 200;

const file = process.argv[2];
if (!file) throw new Error('Give the path of a Wiktextract .jsonl.gz file');

/** @type {Map<string, [string, string, string][]>} word to its old senses: part of speech, label, definition */
const old = new Map();
/** how many senses each word has in all, and how many of them are old (a sense with no definition is not counted) */
const total = new Map();
const oldCount = new Map();
/** words whose first sense, the commonest by Wiktionary's order, is old */
const firstOld = new Set();
/** words seen so far (for the first sense) */
const seen = new Set();
/** words with a sense that is still current: kept for the names below */
const current = new Set();

for await (const line of createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity })) {
	const e = JSON.parse(line);
	if (e.lang_code !== 'en' || !e.word) continue;
	for (const s of e.senses ?? []) {
		const tags = s.tags ?? [];
		const label = tags.includes('obsolete') ? 'obsolete' : tags.includes('archaic') ? 'archaic' : '';
		const gloss = s.glosses?.at(-1);
		// (a misspelling is no sense of the word: Wiktionary lists "thou" as one of "though")
		if (!gloss || tags.includes('misspelling')) continue;
		total.set(e.word, (total.get(e.word) ?? 0) + 1);
		if (!seen.has(e.word)) {
			seen.add(e.word);
			if (label) firstOld.add(e.word);
		}
		if (!label) {
			current.add(e.word);
			continue;
		}
		oldCount.set(e.word, (oldCount.get(e.word) ?? 0) + 1);
		const list = old.get(e.word) ?? [];
		if (!old.has(e.word)) old.set(e.word, list);
		if (list.length < SENSES) list.push([e.pos, label, gloss.length > LONGEST ? `${gloss.slice(0, LONGEST - 1)}…` : gloss]);
	}
}

// a word counts when its first sense is old and at least half of its senses are ("hither" and "thou" have current senses too; "bad" has no old one)
const mostly = (/** @type {string} */ w) => firstOld.has(w) && (oldCount.get(w) ?? 0) * 2 >= (total.get(w) ?? 0);
const words = Object.fromEntries([...old].filter(([w]) => mostly(w) && !(current.has(w.toLowerCase()) && w !== w.toLowerCase() && !mostly(w.toLowerCase())) && w.length > 1).sort(([a], [b]) => (a < b ? -1 : 1)));
// names with a current sense: a capitalised word in the middle of a sentence that is one of these is left alone
const names = [...current].filter((w) => /^\p{Lu}/u.test(w) && Object.hasOwn(words, w.toLowerCase())).map((w) => w.toLowerCase());
writeFileSync(OUT, JSON.stringify({ words, names: names.sort() }));
console.log(`${Object.keys(words).length} words, ${names.length} of them also names`);
