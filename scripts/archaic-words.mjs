// Builds src/lib/server/archaicWords.json, the words Reference mode's Archaic words submode marks: those Wiktionary labels archaic or
// obsolete in every sense. Takes a Wiktextract JSONL file, gzipped, from https://kaikki.org/dictionary/rawdata.html (the English-only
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
/** words with a sense that is still current */
const current = new Set();

for await (const line of createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity })) {
	const e = JSON.parse(line);
	if (e.lang_code !== 'en' || !e.word) continue;
	for (const s of e.senses ?? []) {
		const tags = s.tags ?? [];
		const label = tags.includes('obsolete') ? 'obsolete' : tags.includes('archaic') ? 'archaic' : '';
		if (!label) {
			current.add(e.word);
			continue;
		}
		const gloss = s.glosses?.at(-1);
		if (!gloss) continue;
		const list = old.get(e.word) ?? [];
		if (!old.has(e.word)) old.set(e.word, list);
		if (list.length < SENSES) list.push([e.pos, label, gloss.length > LONGEST ? `${gloss.slice(0, LONGEST - 1)}…` : gloss]);
	}
}

const words = Object.fromEntries([...old].filter(([w]) => !current.has(w) && !current.has(w.toLowerCase()) && w.length > 1).sort(([a], [b]) => (a < b ? -1 : 1)));
// names with a current sense: a capitalised word in the middle of a sentence that is one of these is left alone
const names = [...current].filter((w) => /^\p{Lu}/u.test(w) && Object.hasOwn(words, w.toLowerCase())).map((w) => w.toLowerCase());
writeFileSync(OUT, JSON.stringify({ words, names: names.sort() }));
console.log(`${Object.keys(words).length} words, ${names.length} of them also names`);
