// Loads HathiTrust's catalogue into the `hathi_volume` table: every volume of the Hathifiles whose rights code is `pd`
// (public domain everywhere). Only the metadata files are read; no volume's text or page is fetched.
// Run scripts/migrate-hathitrust.sql once first.
//
//   node scripts/hathitrust-catalogue.mjs path/to/hathi_full_YYYYMMDD.txt.gz     (a copy you have downloaded: about 1.2 GB)
//   node scripts/hathitrust-catalogue.mjs https://www.hathitrust.org/files/hathifiles/hathi_full_YYYYMMDD.txt.gz
//
// The file is read as a stream, so it is never held in memory. The rows go into a new table that replaces the old one
// only when all of them are in, so a run that fails leaves the catalogue as it was, and searches go on working while it runs.
// Safe to re-run; the full file comes out on the 1st of each month. Hathifiles are CC0 (https://www.hathitrust.org/hathifiles).
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { Readable } from 'node:stream';
import dotenv from 'dotenv';
import postgres from 'postgres';
import { parseLine } from '../src/lib/server/sources/hathitrust-rows.js';

dotenv.config();
const source = process.argv[2];
if (!source) {
	console.error('Give the path (or address) of a hathi_full_YYYYMMDD.txt.gz file.');
	process.exit(1);
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

let raw;
if (/^https?:\/\//.test(source)) {
	const res = await fetch(source, { headers: { 'user-agent': 'Exegeezer catalogue builder' } });
	if (!res.ok || !res.body) throw new Error(`${source}: ${res.status}`);
	raw = Readable.fromWeb(/** @type {any} */ (res.body));
} else raw = createReadStream(source);

const sql = postgres(process.env.DATABASE_URL);
const BATCH = 5000;
let seen = 0;
let kept = 0;

try {
	await sql`drop table if exists hathi_volume_new`;
	await sql`create table hathi_volume_new (like hathi_volume including defaults)`;
	/** @type {import('../src/lib/server/sources/hathitrust-rows.js').Volume[]} */
	let batch = [];
	const flush = async () => {
		if (!batch.length) return;
		await sql`insert into hathi_volume_new ${sql(batch.map((v) => ({ htid: v.htid, title: v.title, author: v.author, year: v.year, lang: v.lang, volume: v.volume, bib_key: v.bibKey, haystack: v.haystack })))} on conflict do nothing`;
		kept += batch.length;
		batch = [];
	};
	// made only now: a line reader starts reading at once, and lines it reads before the loop begins are lost
	const lines = createInterface({ input: source.endsWith('.gz') ? raw.pipe(createGunzip()) : raw, crlfDelay: Infinity });
	for await (const line of lines) {
		if (!line || line.startsWith('htid\t')) continue; // the full files have no header line, but a copy with one is fine
		seen++;
		const v = parseLine(line);
		if (v) batch.push(v);
		if (batch.length >= BATCH) await flush();
		if (seen % 1_000_000 === 0) console.log(`${seen.toLocaleString()} volumes read, ${kept.toLocaleString()} public-domain so far`);
	}
	await flush();
	if (!seen) throw new Error('The file had no volumes in it; the catalogue is left as it was.');
	console.log('Indexing…');
	await sql`create index hathi_volume_new_haystack_idx on hathi_volume_new using gin (haystack gin_trgm_ops)`;
	await sql`create index hathi_volume_new_lang_idx on hathi_volume_new (lang)`;
	await sql`alter table hathi_volume_new add primary key (htid)`;
	await sql.begin(async (tx) => {
		await tx`drop table hathi_volume`;
		await tx`alter table hathi_volume_new rename to hathi_volume`;
		await tx`alter index hathi_volume_new_haystack_idx rename to hathi_volume_haystack_idx`;
		await tx`alter index hathi_volume_new_lang_idx rename to hathi_volume_lang_idx`;
		await tx`alter index hathi_volume_new_pkey rename to hathi_volume_pkey`;
	});
	console.log(`${kept.toLocaleString()} public-domain volumes of ${seen.toLocaleString()} are now in the catalogue.`);
} catch (e) {
	await sql`drop table if exists hathi_volume_new`.catch(() => {});
	throw e;
} finally {
	await sql.end();
}
