// Loads the Text Creation Partnership's index of early English books (EEBO), early American books (Evans) and
// eighteenth-century books (ECCO) into the `eebo_text` table. Only the index is read; no book is fetched. Run scripts/migrate-eebo.sql (and migrate-eebo-years.sql) once first.
//
//   node scripts/eebo-catalogue.mjs                  (reads TCP.csv from the Partnership's repository on GitHub, about 29 MB)
//   node scripts/eebo-catalogue.mjs path/to/TCP.csv  (a copy you have downloaded)
//
// The rows go into a new table that replaces the old one only when all of them are in, so a run that fails leaves the
// catalogue as it was. Safe to re-run. The index is CC0 (https://github.com/textcreationpartnership/Texts).
import { readFile } from 'node:fs/promises';
import dotenv from 'dotenv';
import postgres from 'postgres';
import { COLUMNS, parseCsv, parseRow } from '../src/lib/server/sources/eebo-rows.js';

dotenv.config();
const source = process.argv[2] ?? 'https://raw.githubusercontent.com/textcreationpartnership/Texts/master/TCP.csv';
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');

let text;
if (/^https?:\/\//.test(source)) {
	const res = await fetch(source, { headers: { 'user-agent': 'Exegeezer catalogue builder' } });
	if (!res.ok) throw new Error(`${source}: ${res.status}`);
	text = await res.text();
} else text = await readFile(source, 'utf8');

const [head, ...rows] = parseCsv(text);
if (head?.join() !== COLUMNS.join()) throw new Error(`The index's columns have changed: ${head?.join()}. The catalogue is left as it was.`);
const books = rows.map(parseRow).filter((b) => !!b);
if (!books.length) throw new Error('The index had no books in it; the catalogue is left as it was.');

const sql = postgres(process.env.DATABASE_URL);
const BATCH = 2000;
try {
	await sql`drop table if exists eebo_text_new`;
	await sql`create table eebo_text_new (like eebo_text including defaults)`;
	for (let i = 0; i < books.length; i += BATCH) await sql`insert into eebo_text_new ${sql(books.slice(i, i + BATCH))} on conflict do nothing`;
	console.log('Indexing…');
	await sql`create index eebo_text_new_haystack_idx on eebo_text_new using gin (haystack gin_trgm_ops)`;
	await sql`create index eebo_text_new_years_idx on eebo_text_new (year_from, year_to)`;
	await sql`alter table eebo_text_new add primary key (id)`;
	await sql.begin(async (tx) => {
		await tx`drop table eebo_text`;
		await tx`alter table eebo_text_new rename to eebo_text`;
		await tx`alter index eebo_text_new_haystack_idx rename to eebo_text_haystack_idx`;
		await tx`alter index eebo_text_new_years_idx rename to eebo_text_years_idx`;
		await tx`alter index eebo_text_new_pkey rename to eebo_text_pkey`;
	});
	console.log(`${books.length.toLocaleString()} books are now in the catalogue.`);
} catch (e) {
	await sql`drop table if exists eebo_text_new`.catch(() => {});
	throw e;
} finally {
	await sql.end();
}
