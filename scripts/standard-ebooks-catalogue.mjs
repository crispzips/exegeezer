// Writes src/lib/server/sources/standard-ebooks-catalog.json: the ebooks of Standard Ebooks, each as [path, title, authors],
// where the path is what follows https://standardebooks.org/ebooks/ ("jane-austen/pride-and-prejudice").
// It reads the site's public list of ebooks (/ebooks), which its robots.txt allows; the book texts and downloads it asks automated
// clients to leave alone are not touched. The adapter reads each book's text from the project's repository on GitHub.
//
//   node scripts/standard-ebooks-catalogue.mjs
import { writeFileSync } from 'node:fs';

const LIST = 'https://standardebooks.org/ebooks?per-page=48&page=';
const OUT = new URL('../src/lib/server/sources/standard-ebooks-catalog.json', import.meta.url);
const decode = (/** @type {string} */ s) =>
	s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
		if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
		return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[/** @type {'amp'} */ (e.toLowerCase())];
	});

/** @type {Map<string, [string, string, string]>} */
const books = new Map();
for (let page = 1; page < 200; page++) {
	const res = await fetch(LIST + page, { headers: { 'user-agent': 'Exegeezer catalogue builder' } });
	if (!res.ok) throw new Error(`${LIST}${page}: ${res.status}`);
	const html = await res.text();
	const items = html.split(/<li typeof="schema:Book"/).slice(1);
	let added = 0;
	for (const item of items) {
		const path = /about="\/ebooks\/([^"]+)"/.exec(item)?.[1];
		const title = /property="schema:name">([^<]*)</.exec(item)?.[1];
		const authors = [...item.matchAll(/<p class="author"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => m[1]).join('');
		if (!path || !title || books.has(path)) continue;
		books.set(path, [path, decode(title).trim(), [...authors.matchAll(/property="schema:name">([^<]*)</g)].map((m) => decode(m[1]).trim()).join('; ')]);
		added++;
	}
	if (!added) break;
	await new Promise((r) => setTimeout(r, 1000));
}
const rows = [...books.values()].sort((a, b) => a[0].localeCompare(b[0]));
writeFileSync(OUT, JSON.stringify(rows).replace(/\],\[/g, '],\n['));
console.log(`${rows.length} ebooks written to ${OUT.pathname}`);
