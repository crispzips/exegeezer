// Writes src/lib/server/sources/gretil-catalog.json: the TEI texts of GRETIL (Göttingen Register of Electronic Texts in Indian
// Languages), each with the title, author, "input by" credit and category GRETIL's index page gives it, and its size in the
// ambuda-org/gretil clone on GitHub, where the adapter reads the text from. The index page is the only place that has them: the
// TEI headers leave the author empty and the title unclassified.
// Needs the GitHub CLI signed in (`gh auth login`) for the clone's file list (one request).
//
//   node scripts/gretil-catalog.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const INDEX = 'https://gretil.sub.uni-goettingen.de/gretil.html';
const OUT = new URL('../src/lib/server/sources/gretil-catalog.json', import.meta.url);

const res = await fetch(INDEX, { headers: { 'user-agent': 'Exegeezer catalogue builder' } });
if (!res.ok) throw new Error(`${INDEX}: ${res.status}`);
const html = await res.text();

/** @param {string} s */
const decode = (s) =>
	s
		.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
		.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&nbsp;/g, ' ');
const clean = (/** @type {string} */ s) =>
	decode(s.replace(/<[^>]+>/g, ' '))
		.replace(/\s+/g, ' ')
		.trim();

// the files in the clone, with sizes
const tree = execFileSync(
	'gh',
	[
		'api',
		'repos/ambuda-org/gretil/git/trees/main?recursive=1',
		'--jq',
		'.tree[] | select(.type=="blob") | [.size, .path] | @tsv'
	],
	{ encoding: 'utf8', maxBuffer: 50_000_000 }
);
/** @type {Map<string, { size: number, path: string }>} */
const files = new Map();
for (const line of tree.split('\n')) {
	const [size, path] = line.split('\t');
	if (path?.endsWith('.xml') && path.includes('/tei/'))
		files.set(path.split('/').pop() ?? '', { size: Number(size), path });
}

/** words before the first colon of a label that are a work, not an author */
const WORKS =
	/^(?:mahabharata|ramayana|rgveda|atharvaveda|samaveda|yajurveda|harivamsa|bhagavadgita|upanisad|purana|[\w -]*?(?:purana|samhita|upanisad|sutra|brahmana|smrti|gita))\b/i;

/** @param {string} label "Kalidasa: Meghaduta (input by Asko Parpola)" */
function parseLabel(label) {
	let rest = label;
	let inputBy = '';
	const m = /\s*\((?:[^()]*?,\s*)?input by([^)]*)\)\s*$/i.exec(rest);
	if (m) {
		inputBy = m[1].replace(/^[\s:]+/, '').trim();
		rest = rest.slice(0, m.index);
	}
	let author = '';
	const c = /^([^:[\]]{2,70}?):\s+(.+)$/.exec(rest);
	if (
		c &&
		c[1]
			.replace(/\([^)]*\)/g, '')
			.split(/\s+/)
			.filter(Boolean).length <= 5 &&
		!/\d/.test(c[1]) &&
		!WORKS.test(c[1])
	) {
		author = c[1].replace(/\s*\([^)]*\)/g, '').trim();
		rest = c[2];
	}
	return { author, title: rest.trim(), inputBy: inputBy === '…' ? '' : inputBy };
}

// walk the page: headings give the category, an item whose text is followed by a list names the work, its TEI links belong to it
/** @type {string[]} */
const path = [];
/** @type {{ label: string, path: string } | null} */
let current = null;
/** @type {Map<string, { label: string, path: string }>} */
const found = new Map();
const TOKEN =
	/<h([2-5])\b[^>]*>([\s\S]*?)<\/h\1>|<li>\s*((?:(?!<li|<ul|<a\s+href)[\s\S]){1,400}?)<ul\b|href="gretil\/corpustei\/([^/"]+\.xml)"/g;
let m;
while ((m = TOKEN.exec(html))) {
	if (m[1]) {
		const level = Number(m[1]);
		path.length = Math.max(0, level - 2);
		path[level - 2] = clean(m[2]);
	} else if (m[3]) {
		const label = clean(m[3].replace(/<br\s*\/?>[\s\S]*$/i, ''));
		current = label ? { label, path: path.filter(Boolean).join(' › ') } : current;
	} else if (m[4] && current && !found.has(m[4])) {
		found.set(m[4], current);
	}
}

/** the first match of `re` in the start of a file of the clone @param {string} path @param {RegExp} re */
async function tei(path, re) {
	const r = await fetch(
		`https://raw.githubusercontent.com/ambuda-org/gretil/main/${path.split('/').map(encodeURIComponent).join('/')}`,
		{ headers: { range: 'bytes=0-6000', 'user-agent': 'Exegeezer catalogue builder' } }
	);
	return r.ok ? clean(re.exec(await r.text())?.[1] ?? '') : '';
}

const LANGS = /** @type {Record<string, string>} */ ({
	sa: 'Sanskrit',
	xct: 'Classical Tibetan',
	'ta-sa': 'Tamil and Sanskrit'
});
/** @type {Record<string, any>[]} */
const rows = [];
let unlisted = 0;
for (const [file, info] of [...files].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
	const prefix = file.split('_')[0];
	const row = found.get(file);
	const stem = file.replace(/\.xml$/, '').replace(/^[a-z-]+_/, '');
	if (!row) unlisted++;
	// a file the index page does not list (a part of a larger text) is titled by its own TEI header
	const headerTitle = row ? '' : await tei(info.path, /<title>([^<]+)<\/title>/);
	const p = row ? parseLabel(row.label) : { author: '', title: headerTitle || stem, inputBy: '' };
	rows.push({
		file,
		title: p.title,
		author: p.author,
		inputBy: p.inputBy,
		category: row?.path ?? '',
		language: LANGS[prefix] ?? 'Sanskrit',
		size: info.size
	});
}
// the same label on several files (a text in several parts): say which file, so the results can be told apart
/** @type {Map<string, number>} */
const same = new Map();
for (const r of rows)
	same.set(`${r.author}|${r.title}`, (same.get(`${r.author}|${r.title}`) ?? 0) + 1);
for (const r of rows)
	if ((same.get(`${r.author}|${r.title}`) ?? 0) > 1)
		r.title = `${r.title} (${r.file.replace(/\.xml$/, '').replace(/^[a-z-]+_/, '')})`;

writeFileSync(OUT, JSON.stringify(rows));
console.log(
	`${rows.length} texts (${unlisted} not found on the index page; titled by file name), ${rows.filter((r) => r.author).length} with an author`
);
