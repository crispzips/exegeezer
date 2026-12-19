// Builds src/lib/server/wordFrequencies.json, the words Reference mode's Rare words submode ranks by how common they are:
// the most frequent words of Peter Norvig's "Natural Language Corpus Data" (https://norvig.com/ngrams/count_1w.txt, counts from the
// Google Web Trillion Word Corpus; the data is free to use, the code that goes with it MIT-licensed), in order, plain letters only.
//   node scripts/word-frequencies.mjs path/to/count_1w.txt
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = new URL('../src/lib/server/wordFrequencies.json', import.meta.url);
/** how many words are kept: a word past these is as good as unlisted */
const KEPT = 100000;

const file = process.argv[2];
if (!file) throw new Error('Give the path of Norvig\'s count_1w.txt');

const words = readFileSync(file, 'utf8')
	.split('\n')
	.map((line) => line.split('\t')[0])
	.filter((w) => /^[a-z]{2,}$/.test(w) || w === 'a' || w === 'i')
	.slice(0, KEPT);

writeFileSync(OUT, JSON.stringify({ words }));
console.log(`${words.length} words written; the last is "${words.at(-1)}"`);
