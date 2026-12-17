/**
 * Bakes the languages of each outside source into src/lib/server/sources/source-languages.json, for the source list's
 * language filter. Run from the repository root, with DATABASE_URL set (HathiTrust's volumes are counted there):
 *
 *     node --env-file=.env scripts/source-languages.mjs
 *
 * It takes about ten minutes, most of it Zenodo's limit of 30 searches a minute.
 * A source passes a language when it has at least one text in it. Sources with no language field to ask (PubMed, arXiv,
 * Markdown docs) and the single-language ones are set by hand in FIXED.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import postgres from 'postgres';

const OUT = 'src/lib/server/sources/source-languages.json';

/** set by hand. EEBO's are those of the Oxford Text Archive's 25,368-book subset; its index names no language */
const FIXED = {
	wikisource: ['English'], // only the English editions are searched
	wikibooks: ['English'],
	'standard-ebooks': ['English'],
	eebo: ['English', 'French', 'Latin', 'Scots', 'Welsh'],
	kanripo: ['Chinese', 'Literary Chinese'],
	poetrydb: ['English'],
	datasworn: ['English'],
	cairn: ['English'],
	'federal-register': ['English'],
	ecfr: ['English'],
	devdocs: ['English'],
	'markdown-docs': ['English'],
	pubmed: ['English'],
	arxiv: ['English']
};

const display = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' });
/** not languages: undetermined, several, none, uncoded */
const NOT_ONE = new Set(['und', 'mul', 'zxx', 'mis']);
/** @param {string} code an ISO 639 code (or a tag beginning with one) @returns {string | null} the language's English name */
function nameOf(code) {
	const c = String(code).trim().toLowerCase().split(/[-_]/)[0];
	if (!/^[a-z]{2,3}$/.test(c) || NOT_ONE.has(c)) return null;
	return display.of(c) ?? null;
}
const names = (/** @type {Iterable<string>} */ codes) => [...new Set([...codes].map(nameOf).filter((n) => n !== null))];
const sorted = (/** @type {string[]} */ list) => [...new Set(list)].sort((a, b) => a.localeCompare(b, 'en'));

const pause = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
async function get(/** @type {string} */ url, as = 'json') {
	for (let tries = 1; ; tries++) {
		const res = await fetch(url, { headers: { 'User-Agent': 'exegeezer-catalogue' }, signal: AbortSignal.timeout(120_000) }).catch((e) => ({ ok: false, status: e.message }));
		if (res.ok) return as === 'json' ? res.json() : res.text();
		if (tries === 5) throw new Error(`${res.status} from ${url}`);
		await pause(tries * 15_000);
	}
}

const out = { ...FIXED };

const gutenberg = JSON.parse(readFileSync('src/lib/server/sources/gutenberg-catalog.json', 'utf8'));
out.gutenberg = names(gutenberg.flatMap((r) => String(r[3]).split(';')));

const sql = postgres(process.env.DATABASE_URL);
const hathi = (await sql`select distinct lang from hathi_volume`).map((r) => r.lang);
await sql.end();
if (!hathi.length) throw new Error('The HathiTrust catalogue is not loaded: its languages would come out empty.');
out.hathitrust = names(hathi);

for (const [id, file] of [['gretil', 'gretil-catalog'], ['sarit', 'sarit-catalog']]) {
	const rows = JSON.parse(readFileSync(`src/lib/server/sources/${file}.json`, 'utf8'));
	out[id] = rows.flatMap((r) => r.language.split(' and '));
}

const wellcome = await get('https://api.wellcomecollection.org/catalogue/v2/works?pageSize=1&items.locations.license=pdm,cc-0,cc-by&items.locations.locationType=iiif-presentation&workType=a&aggregations=languages');
out.wellcome = names(wellcome.aggregations.languages.buckets.map((b) => b.data.id));

const tree = await get('https://api.github.com/repos/suttacentral/bilara-data/git/trees/published?recursive=1');
out.suttacentral = names(tree.tree.flatMap((t) => /^translation\/([^/]+)\/.+\.json$/.exec(t.path)?.[1] ?? []));

const listing = await get('https://api.github.com/repos/OpenITI/RELEASE/contents/metadata');
const file = listing.map((f) => f.name).filter((n) => /^OpenITI_metadata_[\d-]+\.tsv$/.test(n)).sort().at(-1);
const [head, ...rows] = (await get(`https://raw.githubusercontent.com/OpenITI/RELEASE/HEAD/metadata/${file}`, 'text')).split(/\r?\n/).map((l) => l.split('\t'));
out.openiti = names(rows.flatMap((r) => (r[head.indexOf('language')] ?? '').split(',')));

const scaife = await get('https://scaife.perseus.org/library/json/');
out.perseus = sorted(scaife.texts.flatMap((t) => {
	if (String(t.urn).startsWith('urn:cts:perslit:')) return ['Persian'];
	// the catalogue gives a name (its Greek is the ancient language, its Farsi is Persian) or else a code, `far` being its own for Farsi
	const h = [t.human_lang, t.lang].find((c) => c && c !== 'None') ?? '';
	if (/^[A-Z]/.test(h)) return [{ Greek: 'Ancient Greek', Farsi: 'Persian' }[h] ?? h];
	return nameOf(h === 'far' ? 'fa' : h) ?? [];
}));

// Internet Archive and Zenodo hold too much to list, so each is asked about every language the others have. Both use
// the terminological three-letter codes or the bibliographic ones, which differ for these
const TERMINOLOGICAL = { alb: 'sqi', arm: 'hye', baq: 'eus', bur: 'mya', chi: 'zho', cze: 'ces', dut: 'nld', fre: 'fra', geo: 'kat', ger: 'deu', gre: 'ell', ice: 'isl', mac: 'mkd', mao: 'mri', may: 'msa', per: 'fas', rum: 'ron', slo: 'slk', tib: 'bod', wel: 'cym' };
const candidates = hathi.map((c) => c.trim().toLowerCase()).filter((c) => /^[a-z]{3}$/.test(c) && nameOf(c));

const IA = 'mediatype:texts AND NOT collection:inlibrary AND NOT collection:printdisabled AND NOT access-restricted-item:true AND format:DjVuTXT';
const archive = [];
const queue = [...candidates];
await Promise.all(Array.from({ length: 4 }, async () => {
	for (let code = queue.pop(); code; code = queue.pop()) {
		const q = `${IA} AND language:(${code} OR ${TERMINOLOGICAL[code] ?? code} OR "${nameOf(code)}")`;
		const data = await get(`https://archive.org/advancedsearch.php?${new URLSearchParams({ q, rows: '0', output: 'json' })}`);
		if (data.response.numFound > 0) archive.push(nameOf(code));
	}
}));
out['internet-archive'] = archive;

const zenodo = [];
for (const code of candidates) {
	const q = `language:${TERMINOLOGICAL[code] ?? code} AND access.files:public AND (files.types:txt OR files.types:md OR files.types:html)`;
	const data = await get(`https://zenodo.org/api/records?${new URLSearchParams({ q, size: '1' })}`);
	if (data.hits.total > 0) zenodo.push(nameOf(code));
	await pause(2100);
}
out.zenodo = zenodo;

const result = Object.fromEntries(Object.keys(out).sort().map((id) => [id, sorted(out[id])]));
for (const [id, list] of Object.entries(result)) console.log(id, list.length);
writeFileSync(OUT, JSON.stringify(result) + '\n');
