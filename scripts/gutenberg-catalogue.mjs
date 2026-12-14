// Writes src/lib/server/sources/gutenberg-catalog.json: the texts of Project Gutenberg, each as [number, title, authors, language, year issued],
// from Gutenberg's own machine-readable catalog (pg_catalog.csv, which its robot-access policy offers for this use and puts in the public domain).
// Only the catalog is fetched here; the adapter reads each book's text from a Gutenberg mirror, never from www.gutenberg.org.
//
//   node scripts/gutenberg-catalogue.mjs [path/to/pg_catalog.csv]   (a local copy of the file, to avoid downloading it again)
import { readFileSync, writeFileSync } from 'node:fs';

const FEED = 'https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv';
const OUT = new URL('../src/lib/server/sources/gutenberg-catalog.json', import.meta.url);

let csv;
if (process.argv[2]) csv = readFileSync(process.argv[2], 'utf8');
else {
	const res = await fetch(FEED, { headers: { 'user-agent': 'Exegeezer catalogue builder' } });
	if (!res.ok) throw new Error(`${FEED}: ${res.status}`);
	csv = await res.text();
}

/** @param {string} s @returns {string[][]} */
function parse(s) {
	/** @type {string[][]} */
	const rows = [];
	let row = [];
	let field = '';
	let quoted = false;
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (quoted) {
			if (c === '"') {
				if (s[i + 1] === '"') (field += '"'), i++;
				else quoted = false;
			} else field += c;
		} else if (c === '"') quoted = true;
		else if (c === ',') (row.push(field), (field = ''));
		else if (c === '\n' || c === '\r') {
			if (c === '\r' && s[i + 1] === '\n') i++;
			row.push(field);
			field = '';
			if (row.length > 1 || row[0]) rows.push(row);
			row = [];
		} else field += c;
	}
	if (field || row.length) (row.push(field), rows.push(row));
	return rows;
}

const [head, ...body] = parse(csv.replace(/^\uFEFF/, ''));
const col = Object.fromEntries(head.map((h, i) => [h, i]));
for (const h of ['Text#', 'Type', 'Issued', 'Title', 'Language', 'Authors'])
	if (!(h in col)) throw new Error(`pg_catalog.csv has no ${h} column`);

const tidy = (/** @type {string} */ s) => s.replace(/\s*[\r\n]+\s*/g, ': ').replace(/\s+/g, ' ').trim();
const rows = body
	.filter((r) => r[col.Type] === 'Text' && /^\d+$/.test(r[col['Text#']]) && r[col.Title])
	.map((r) => [
		Number(r[col['Text#']]),
		tidy(r[col.Title]),
		tidy(r[col.Authors]),
		r[col.Language].trim(), // codes joined by ";" for a text in several languages
		Number(r[col.Issued].slice(0, 4)) || 0
	])
	.sort((a, b) => /** @type {number} */ (a[0]) - /** @type {number} */ (b[0]));

writeFileSync(OUT, JSON.stringify(rows).replace(/\],\[/g, '],\n['));
console.log(`${rows.length} texts written to ${OUT.pathname}`);
