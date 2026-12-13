// Builds a table of contents of every text in the Kanseki Repository (Kanripo), from its catalogue repo kanripo/KR-Catalog
// (CC BY-SA 4.0): the `KR/KR<n><letter>.txt` files, one per category, each an org-mode outline of the texts in it.
//
//   node scripts/kanripo-toc.mjs [outDir]      (default: research/kanripo)
//
// Writes toc.json (one record per text, for a later adapter) and toc.md (for reading). It fetches ~100 small files from
// raw.githubusercontent.com (not the throttled API), one at a time.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const RAW = 'https://raw.githubusercontent.com/kanripo/KR-Catalog/master/';
const out = process.argv[2] ?? 'research/kanripo';

async function get(path) {
	for (let attempt = 0; attempt < 4; attempt++) {
		const res = await fetch(RAW + path);
		if (res.ok) return res.text();
		if (res.status === 404) throw new Error(`404 ${path}`);
		await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
	}
	throw new Error(`could not fetch ${path}`);
}

// the four-level outline in README.org: KR1 經部 > KR1a 易類
const readme = await get('README.org');
const divisions = []; // { id, name, categories: [{ id, name }] }
for (const line of readme.split('\n')) {
	let m = line.match(/^\*\* (KR\d) (.+)$/);
	if (m) divisions.push({ id: m[1], name: m[2].trim(), categories: [] });
	m = line.match(/^\*\*\* \[\[file:KR\/(KR\d[a-z]+)\.txt\]\[KR\d[a-z]+ (.+)\]\]/);
	if (m && divisions.length) divisions[divisions.length - 1].categories.push({ id: m[1], name: m[2].trim() });
}

/** @typedef {{ id: string, title: string, dynasty: string, author: string, people: { name: string, function: string, dynasty: string }[], extent: string, source: string, baseEdition: string, category: string, division: string }} Text */
/** @type {Text[]} */
const texts = [];
for (const d of divisions) {
	for (const c of d.categories) {
		const body = await get(`KR/${c.id}.txt`);
		/** @type {Text | null} */
		let cur = null;
		/** @type {{ name: string, function: string, dynasty: string } | null} */
		let person = null;
		for (const line of body.split('\n')) {
			const t = line.match(/^\*\*\* (KR\d[a-z]\d{4}) (.*)$/);
			if (t) {
				// "title-dynasty-author", sometimes with fewer parts
				const [title, dynasty = '', ...rest] = t[2].trim().split('-');
				cur = { id: t[1], title, dynasty, author: rest.join('-'), people: [], extent: '', source: '', baseEdition: '', category: c.id, division: d.id };
				texts.push(cur);
				person = null;
				continue;
			}
			if (!cur) continue;
			let m = line.match(/^\*{5} (.+)$/);
			if (m && !/^(SJB|ZHDZ|WYG|[A-Z0-9_]+)$/.test(m[1].trim())) {
				person = { name: m[1].trim(), function: '', dynasty: '' };
				cur.people.push(person);
				continue;
			}
			m = line.match(/^\s*:([A-Z_]+):\s*(.*)$/);
			if (!m) continue;
			const [, key, value] = m;
			if (key === 'EXTENT') cur.extent = value.trim();
			else if (key === 'SOURCE') cur.source = value.trim();
			else if (key === 'BASEEDITION') cur.baseEdition = value.trim();
			else if (person && key === 'FUNCTION') person.function = value.trim();
			else if (person && key === 'DYNASTY') person.dynasty = value.trim();
		}
	}
}

await mkdir(out, { recursive: true });
await writeFile(join(out, 'toc.json'), JSON.stringify({ built: new Date().toISOString().slice(0, 10), divisions, texts }));

// the readable table of contents
const lines = [
	'# Kanripo: table of contents',
	'',
	`Built ${new Date().toISOString().slice(0, 10)} from kanripo/KR-Catalog (CC BY-SA 4.0) by scripts/kanripo-toc.mjs. ${texts.length} texts. Text id = repository name on github.com/kanripo.`,
	''
];
for (const d of divisions) {
	const dt = texts.filter((t) => t.division === d.id);
	lines.push(`## ${d.id} ${d.name} (${dt.length})`, '');
	for (const c of d.categories) {
		const ct = dt.filter((t) => t.category === c.id);
		lines.push(`### ${c.id} ${c.name} (${ct.length})`, '');
		for (const t of ct) lines.push(`- ${t.id} ${t.title}${t.dynasty ? ` · ${t.dynasty}` : ''}${t.author ? ` · ${t.author}` : ''}${t.extent ? ` · ${t.extent}` : ''}`);
		lines.push('');
	}
}
await writeFile(join(out, 'toc.md'), lines.join('\n'));

// a summary to the terminal
console.log(`${texts.length} texts`);
for (const d of divisions) {
	console.log(`${d.id} ${d.name}: ${texts.filter((t) => t.division === d.id).length}`);
	for (const c of d.categories) console.log(`   ${c.id} ${c.name}: ${texts.filter((t) => t.category === c.id).length}`);
}
const ids = new Set(texts.map((t) => t.id));
console.log(`unique ids ${ids.size}; no author: ${texts.filter((t) => !t.author && !t.people.length).length}; no extent: ${texts.filter((t) => !t.extent).length}`);
