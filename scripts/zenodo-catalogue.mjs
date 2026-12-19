// Loads Zenodo's catalogue into the `zenodo_record` table: every openly accessible record that has a file this app can read
// (Markdown, plain text, HTML, or a PDF), except datasets, software, images and models. Only metadata is fetched; no file is read.
// Run scripts/migrate-zenodo.sql once first.
//
//   node scripts/zenodo-catalogue.mjs                       the whole of Zenodo, oldest first (about 28 hours: see below)
//   node scripts/zenodo-catalogue.mjs --from 2025-01-01 --to 2025-03-31     only records created in these days
//   node scripts/zenodo-catalogue.mjs --types publication,presentation       only these resource types (default: all but
//                                                                           dataset, software, image, model)
//
// It crawls Zenodo's records API a day at a time (a day is cut in halves, again and again, if Zenodo would not page through it:
// searches reach 10,000 hits at most), 100 records a page. Zenodo allows 30 requests a minute, so about 5 million records take
// about 28 hours; the loader reads the rate-limit headers and waits for as long as it is told to. Each finished day is written down
// in `zenodo_crawl`, so a run that stops (Ctrl-C, a lost connection) carries on from there when started again with the same
// arguments; records are upserted, so re-running is safe. Use --refresh to forget the finished days and go through them again.
// Set ZENODO_TOKEN in .env: without it Zenodo pages 25 records at a time.
// Zenodo's metadata is CC0 (https://about.zenodo.org/policies/): each record's own licence is kept with it.
import dotenv from 'dotenv';
import postgres from 'postgres';
import { rowOf } from '../src/lib/server/sources/zenodo-rows.js';

dotenv.config();
const args = process.argv.slice(2);
/** @param {string} name */
const flag = (name) => {
	const i = args.indexOf(name);
	return i >= 0 ? args[i + 1] : undefined;
};
const FROM = flag('--from') ?? '2013-01-01';
const TO = flag('--to') ?? new Date().toISOString().slice(0, 10);
const EXCLUDE = ['dataset', 'software', 'image', 'model'];
const types = flag('--types')?.split(',').map((t) => t.trim()).filter(Boolean);
if (!/^\d{4}-\d{2}-\d{2}$/.test(FROM) || !/^\d{4}-\d{2}-\d{2}$/.test(TO)) throw new Error('--from and --to are dates like 2025-01-31.');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
const TOKEN = (process.env.ZENODO_TOKEN ?? '').trim();
const SIZE = TOKEN ? 100 : 25;
const API = 'https://zenodo.org/api/records';
const MAX_HITS = 9900; // Zenodo stops paging at 10,000
const KINDS = 'filetype:(pdf OR txt OR md OR html)';
const KIND_SCOPE = types ? `resource_type.type:(${types.join(' OR ')})` : `NOT resource_type.type:(${EXCLUDE.join(' OR ')})`;

const sql = postgres(process.env.DATABASE_URL);
const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
let requests = 0;
let kept = 0;
const started = Date.now();

/** One request to the records API, waiting out the rate limit. @param {Record<string, string>} params */
async function get(params) {
	for (let attempt = 0; ; attempt++) {
		requests++;
		let res;
		let body;
		try {
			res = await fetch(`${API}?${new URLSearchParams(params)}`, {
				headers: { 'user-agent': 'Exegeezer catalogue builder', accept: 'application/json', ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
				signal: AbortSignal.timeout(120_000)
			});
			// read here too: a connection can be lost, or run out of time, while the answer is still arriving
			body = res.ok ? await res.json() : await res.text();
		} catch (e) {
			// keeps trying for hours, so that a sleeping computer or a lost connection does not end the crawl
			if (attempt >= 100) throw e;
			const wait = Math.min(10 * (attempt + 1), 300);
			console.log(`  ${/** @type {Error} */ (e).message}; trying again in ${wait} s`);
			await sleep(wait * 1000);
			continue;
		}
		const left = Number(res.headers.get('x-ratelimit-remaining') ?? 1);
		const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0);
		if (res.status === 429) {
			const wait = Number(res.headers.get('retry-after') ?? 30);
			await sleep((wait + 1) * 1000);
			continue;
		}
		if (res.status >= 500 && attempt < 100) {
			await sleep(Math.min(10 * (attempt + 1), 300) * 1000);
			continue;
		}
		if (!res.ok) throw new Error(`Zenodo answered ${res.status}: ${String(body).slice(0, 300)}`);
		// out of requests for this minute: wait for it to end before the next one
		if (left <= 1 && reset) await sleep(Math.max(0, reset * 1000 - Date.now()) + 1000);
		return body;
	}
}

/** the query for records created from `a` to `b` (timestamps, both ends included) @param {string} a @param {string} b */
const query = (a, b) => `${KINDS} AND ${KIND_SCOPE} AND created:[${a} TO ${b}]`;
const params = (/** @type {string} */ q, /** @type {number} */ page) => ({ q, size: String(SIZE), page: String(page), sort: 'oldest', access_status: 'open' });

/** Reads every page of one slice (cutting it in halves if it is too big to page through) and stores its rows. @param {string} a @param {string} b */
async function crawl(a, b) {
	const first = await get(params(query(a, b), 1));
	const total = first.hits.total;
	if (total > MAX_HITS) {
		const t0 = Date.parse(`${a}Z`);
		const t1 = Date.parse(`${b}Z`);
		if (t1 - t0 < 2000) throw new Error(`Cannot cut ${a} to ${b} any finer, and it has ${total} records.`);
		const mid = new Date(Math.floor((t0 + t1) / 2)).toISOString().slice(0, 19);
		const after = new Date(Math.floor((t0 + t1) / 2) + 1000).toISOString().slice(0, 19);
		return (await crawl(a, mid)) + (await crawl(after, b));
	}
	let n = 0;
	for (let page = 1, body = first; ; page++) {
		const rows = body.hits.hits.map(rowOf).filter(Boolean);
		if (rows.length) {
			await sql`insert into zenodo_record ${sql(rows.map((/** @type {import('../src/lib/server/sources/zenodo-rows.js').ZRecord} */ r) => ({ recid: r.recid, file_key: r.fileKey, kind: r.kind, size: r.size, title: r.title, author: r.author, year: r.year, lang: r.lang, license: r.license, rtype: r.rtype, haystack: r.haystack })))}
				on conflict (recid) do update set file_key = excluded.file_key, kind = excluded.kind, size = excluded.size, title = excluded.title, author = excluded.author, year = excluded.year, lang = excluded.lang, license = excluded.license, rtype = excluded.rtype, haystack = excluded.haystack`;
			n += rows.length;
		}
		if (page * SIZE >= total || !body.hits.hits.length) break;
		body = await get(params(query(a, b), page + 1));
	}
	return n;
}

try {
	if (args.includes('--refresh')) await sql`delete from zenodo_crawl where slice between ${FROM} and ${TO}`;
	const done = new Set((await sql`select slice from zenodo_crawl where slice between ${FROM} and ${TO}`).map((r) => r.slice));
	for (let d = Date.parse(`${FROM}T00:00:00Z`); d <= Date.parse(`${TO}T00:00:00Z`); d += 86_400_000) {
		const day = new Date(d).toISOString().slice(0, 10);
		if (done.has(day)) continue;
		const n = await crawl(`${day}T00:00:00`, `${day}T23:59:59`);
		kept += n;
		await sql`insert into zenodo_crawl (slice, records) values (${day}, ${n}) on conflict (slice) do update set records = excluded.records, done_at = now()`;
		if (n || requests % 20 === 0) console.log(`${day}: ${n} records (${kept.toLocaleString()} this run, ${requests} requests, ${Math.round((Date.now() - started) / 60000)} min)`);
	}
	const [{ n }] = await sql`select count(*)::int as n from zenodo_record`;
	console.log(`Done. ${kept.toLocaleString()} records stored this run; ${n.toLocaleString()} in the catalogue.`);
} finally {
	await sql.end();
}
