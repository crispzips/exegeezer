// Lists the words of Boxicons' icon names that get synonyms and keywords (see src/lib/boxiconWords.js), one per line with how many icons use it.
//   node scripts/boxicon-words.mjs > words.txt
import { readdirSync } from 'node:fs';
import { wordsOf, expandable } from '../src/lib/boxiconWords.js';

const dir = 'node_modules/@boxicons/svelte/dist/icons';
const names = readdirSync(dir).filter((f) => f.endsWith('.svelte')).map((f) => f.replace(/\.svelte$/, ''));
const count = new Map();
for (const name of names) for (const w of new Set(wordsOf(name))) if (expandable(w)) count.set(w, (count.get(w) ?? 0) + 1);
for (const [w, n] of [...count].sort((a, b) => a[0].localeCompare(b[0]))) console.log(`${w}\t${n}`);
