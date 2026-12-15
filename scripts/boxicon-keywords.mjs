// Merges the hand-written keywords (src/lib/boxiconKeywords/*.txt, "word|k1|k2|k3|k4|k5") with Datamuse's top synonyms (boxicon-synonyms.mjs wrote
// src/lib/boxiconSynonyms.json) into src/lib/boxiconKeywords.json: { word: { kw: [...], syn: [...] } }, at most eight terms a word, none repeating the word or another term.
//   node scripts/boxicon-keywords.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = 'src/lib/boxiconKeywords';
const synonyms = JSON.parse(readFileSync('src/lib/boxiconSynonyms.json', 'utf8'));
/** @type {Record<string, { kw: string[], syn: string[] }>} */
const merged = {};
for (const file of readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()) {
	for (const line of readFileSync(`${dir}/${file}`, 'utf8').split('\n')) {
		if (!line.trim()) continue;
		const [word, ...rest] = line.split('|').map((s) => s.trim().toLowerCase());
		const seen = new Set([word]);
		const kw = rest.filter((k) => k && !seen.has(k) && seen.add(k));
		const syn = (synonyms[word] ?? []).map((s) => s.toLowerCase()).filter((s) => s && !seen.has(s) && seen.add(s));
		merged[word] = { kw, syn };
	}
}
writeFileSync('src/lib/boxiconKeywords.json', JSON.stringify(merged) + '\n');
const total = Object.values(merged).reduce((n, m) => n + m.kw.length + m.syn.length, 0);
console.error(`${Object.keys(merged).length} words, ${total} terms`);
