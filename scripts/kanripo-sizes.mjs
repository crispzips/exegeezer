// Writes src/lib/server/sources/kanripo-sizes.json: the size in KB of every public repository of github.com/kanripo (what GitHub
// stores: compressed, so the text itself is about two to three times that), by repository name. The adapter uses it to tell
// which texts are too large to import (the compendia: encyclopedias, gazetteers, vast anthologies and sūtra collections).
// Needs the GitHub CLI signed in (`gh auth login`): the listing is ~95 requests, more than anonymous access allows.
//
//   node scripts/kanripo-sizes.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const out = execFileSync('gh', ['api', 'orgs/kanripo/repos?per_page=100&type=public', '--paginate', '--jq', '.[] | [.name, .size] | @tsv'], { encoding: 'utf8', maxBuffer: 50_000_000 });
/** @type {Record<string, number>} */
const sizes = {};
for (const line of out.split('\n')) {
	const [name, size] = line.split('\t');
	if (/^KR[1-6][a-z]\d{4}$/.test(name)) sizes[name] = Number(size);
}
const ids = Object.keys(sizes).sort();
writeFileSync(new URL('../src/lib/server/sources/kanripo-sizes.json', import.meta.url), JSON.stringify(Object.fromEntries(ids.map((i) => [i, sizes[i]]))));
console.log(`${ids.length} repositories, ${Math.round(Object.values(sizes).reduce((a, b) => a + b, 0) / 1000)} MB stored`);
