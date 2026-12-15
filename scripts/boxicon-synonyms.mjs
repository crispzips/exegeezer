// Looks up each word of Boxicons' icon names (src/lib/boxiconWords.js: no stopwords, no `alt`) on Datamuse (https://www.datamuse.com/api/, free, no key needed until 2027-02-01)
// and keeps the top three synonyms it ranks (`rel_syn`), in src/lib/boxiconSynonyms.json. Words found only in brand icons (docker, venmo) are left out, since a thesaurus
// would give another sense of the word ("apple" the fruit). One request at a time, a few a second: it is a one-off run, rerun only when Boxicons is updated.
//   node scripts/boxicon-synonyms.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { wordsOf, expandable } from '../src/lib/boxiconWords.js';

const dir = 'node_modules/@boxicons/svelte/dist/icons';
const out = 'src/lib/boxiconSynonyms.json';
const words = new Map(); // word -> whether any non-brand icon has it
for (const file of readdirSync(dir).filter((f) => f.endsWith('.svelte'))) {
	const brand = !readFileSync(`${dir}/${file}`, 'utf8').includes('"basic": {');
	for (const w of wordsOf(file.replace(/\.svelte$/, ''))) if (expandable(w)) words.set(w, (words.get(w) ?? false) || !brand);
}
const todo = [...words].filter(([, plain]) => plain).map(([w]) => w).sort();
/** @type {Record<string, string[]>} */
const found = {};
let n = 0;
for (const word of todo) {
	const res = await fetch(`https://api.datamuse.com/words?rel_syn=${encodeURIComponent(word)}&max=3`, { headers: { 'User-Agent': 'exegeezer-icon-keywords (one-off build script)' } });
	if (!res.ok) throw new Error(`Datamuse answered ${res.status} for "${word}" after ${n} words`);
	const syns = (await res.json()).map((/** @type {{ word: string }} */ r) => r.word);
	if (syns.length) found[word] = syns;
	if (++n % 100 === 0) console.error(`${n}/${todo.length}`);
	await new Promise((r) => setTimeout(r, 200));
}
writeFileSync(out, JSON.stringify(found, null, '\t') + '\n');
console.error(`${Object.keys(found).length} of ${todo.length} words have synonyms (${words.size - todo.length} brand-only words skipped)`);
