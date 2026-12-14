// Writes src/lib/server/sources/sarit-catalog.json: the TEI texts of the SARIT corpus (github.com/sarit/SARIT-corpus), each with the
// title, author, language, script, licence and credits its TEI header gives it, and its size. A file too large to import whole (the
// Mahābhārata, 38 MB) becomes one row per top-level division (its parvans) with the byte range of each, so the adapter can ask GitHub
// for just that part. The files are read at one fixed commit.
// Needs the GitHub CLI signed in (`gh auth login`) for the file list (one request).
//
//   node scripts/sarit-catalog.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const REPOSITORY = 'sarit/SARIT-corpus';
const COMMIT = '1eac9ee0b055c8d11147edac4a75c76008ccc363';
const RAW = `https://raw.githubusercontent.com/${REPOSITORY}/${COMMIT}/`;
const OUT = new URL('../src/lib/server/sources/sarit-catalog.json', import.meta.url);
/** a file larger than this is split into its top-level divisions */
const WHOLE_MAX = 12_000_000;
const HEAD_BYTES = 40000;
/** not texts: the header template and the corpus's own index file */
const SKIP = new Set(['00-sarit-tei-header-template.xml', 'saritcorpus.xml']);
/** headers that name SARIT itself or nobody as the author */
const NO_AUTHOR = /^(SARIT\b|anonymous|edition by)/i;
/** authors given in Devanagari, in the form the other sources use */
const AUTHOR_LATIN = { व्यास: 'Vyāsa' };
const LANGUAGES = { sa: 'Sanskrit', san: 'Sanskrit', braj: 'Braj Bhasha', hi: 'Hindi' };

const listing = JSON.parse(
	execFileSync('gh', ['api', `repos/${REPOSITORY}/git/trees/${COMMIT}`], {
		maxBuffer: 50_000_000
	}).toString()
);
const files = listing.tree.filter(
	(/** @type {any} */ f) => f.type === 'blob' && f.path.endsWith('.xml') && !SKIP.has(f.path)
);

/** @param {string} s */
const decode = (s) =>
	s
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&amp;/g, '&');
/** @param {string} s */
const clean = (s) =>
	decode(s.replace(/<[^>]+>/g, ' '))
		.replace(/\s+/g, ' ')
		.trim();

/** @param {string} path @param {[number, number]} [range] */
async function get(path, range) {
	const res = await fetch(RAW + path.split('/').map(encodeURIComponent).join('/'), {
		headers: {
			'user-agent': 'Exegeezer catalogue builder',
			...(range ? { range: `bytes=${range[0]}-${range[1]}` } : {})
		}
	});
	if (!res.ok) throw new Error(`${path}: ${res.status}`);
	return res.text();
}

/** @param {string} head the start of a file @param {string} file @param {number} size */
function describe(head, file, size) {
	const titleStmt = /<titleStmt>([\s\S]*?)<\/titleStmt>/.exec(head)?.[1] ?? '';
	const title =
		clean(/<title[^>]*type="main"[^>]*>([\s\S]*?)<\/title>/.exec(titleStmt)?.[1] ?? '') ||
		clean(/<title[^>]*>([\s\S]*?)<\/title>/.exec(titleStmt)?.[1] ?? '') ||
		file.replace(/\.xml$/, '').replace(/[-_]+/g, ' ');
	let author = clean(/<author[^>]*>([\s\S]*?)<\/author>/.exec(titleStmt)?.[1] ?? '');
	if (NO_AUTHOR.test(author)) author = '';
	author = /** @type {Record<string, string>} */ (AUTHOR_LATIN)[author] ?? author;
	const lang = /<text[^>]*\sxml:lang="([^"]+)"/.exec(head)?.[1] ?? '';
	const [code, script = ''] = lang.split('-');
	const licence = /creativecommons\.org\/licenses\/(by[a-z-]*)\/([0-9.]+)/i.exec(head);
	// who made the text: the people named as responsible for it, and the principal
	const names = [
		...new Set(
			[
				...titleStmt.matchAll(
					/<(?:persName|name|principal)\b[^>]*>([\s\S]*?)<\/(?:persName|name|principal)>/g
				)
			].map((m) => clean(m[1]))
		)
	]
		.filter((n) => n && n.length < 80)
		.slice(0, 6);
	const edition = clean(/<editionStmt>([\s\S]*?)<\/editionStmt>/.exec(head)?.[1] ?? '').slice(
		0,
		300
	);
	return {
		file,
		title,
		author,
		language: /** @type {Record<string, string>} */ (LANGUAGES)[code] ?? 'Sanskrit',
		script: script === 'Deva' ? 'Devanagari' : script === 'Latn' ? 'IAST' : '',
		licence: licence ? `${licence[1].toUpperCase()} ${licence[2]}` : '',
		credits: names.join('; '),
		edition,
		size
	};
}

/** @type {any[]} */
const rows = [];
for (const f of files) {
	const head = await get(f.path, [0, HEAD_BYTES - 1]);
	const base = describe(head, f.path, f.size);
	if (f.size <= WHOLE_MAX) {
		rows.push({ id: f.path.replace(/\.xml$/, ''), ...base });
		continue;
	}
	// too large to import whole: one row per top-level division of the body, with its byte range
	const whole = await get(f.path);
	const bodyAt = whole.indexOf('<body>');
	const bodyEnd = whole.lastIndexOf('</body>');
	const marks = [
		...whole
			.slice(bodyAt, bodyEnd)
			.matchAll(/\n\t{3}<div xml:id="([^"]+)"(?: n="(\d+)")?>\s*<head>([^<]*)<\/head>/g)
	];
	const at = (/** @type {number} */ charIndex) => Buffer.byteLength(whole.slice(0, charIndex));
	marks.forEach((m, i) => {
		const start = at(bodyAt + (m.index ?? 0) + 1);
		const end = i + 1 < marks.length ? at(bodyAt + (marks[i + 1].index ?? 0) + 1) : at(bodyEnd);
		const name = m[1].replace(/^./, (c) => c.toUpperCase());
		const n = m[2] ?? String(i + 1).padStart(2, '0');
		rows.push({
			id: `${f.path.replace(/\.xml$/, '')}:${n}`,
			...base,
			title: `${base.title.includes('महाभारत') ? 'Mahābhārata' : base.title}: ${name}`,
			alt: clean(m[3]),
			part: { n, start, end },
			size: end - start
		});
	});
	console.log(`${f.path}: ${marks.length} parts`);
}
rows.sort(
	(a, b) => a.file.localeCompare(b.file, 'en') || (a.part?.n ?? '').localeCompare(b.part?.n ?? '')
);
// the same title on several files (a text and its commentaries): say which file, so the results can be told apart
/** @type {Map<string, number>} */
const same = new Map();
for (const r of rows) same.set(r.title, (same.get(r.title) ?? 0) + 1);
for (const r of rows) if ((same.get(r.title) ?? 0) > 1) r.title = `${r.title} (${r.id})`;
writeFileSync(OUT, JSON.stringify(rows));
console.log(
	`${rows.length} rows, ${rows.filter((r) => r.author).length} with an author, ${rows.filter((r) => !r.licence).length} with no licence stated`
);
