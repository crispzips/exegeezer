// Makes the authority personae of The Exegeezer for every author of every text the corpus adapters (Perseus, OpenITI,
// SuttaCentral, Kanripo, GRETIL) could import, and links each to Wikidata, VIAF and ORCID where the match is confident
// (src/lib/server/preimportAuthors.js). Personae are made exactly as an import makes them, so running it twice, or after an
// import, changes nothing already there. Authors not confidently matched stay unlinked and are listed, with the reason and
// the candidates, in .authority-links/report.json (gitignored) for settling by hand.
//
//   npx tsx scripts/preimport-authors.mjs [--source perseus|openiti|suttacentral|kanripo|gretil|all] [--limit N] [--no-link] [--retry]
// --no-link: make the personae only. --retry: try again authors a past run could not match (they are otherwise skipped).
// (Run with tsx, not node: the app's schema file imports itself without an extension, which node will not resolve.)
// Refuses to touch any database that isn't on localhost. Run migrate-authority-links.sql first.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import dotenv from 'dotenv';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from '../src/lib/server/db/schema.js';
import { CORPORA, corpusAuthors, preimportOne } from '../src/lib/server/preimportAuthors.js';

dotenv.config({ quiet: true });
const { DATABASE_URL } = process.env;
const host = new URL(DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error(`Refusing: database host "${host}" is not local`);

const args = process.argv.slice(2);
const flag = (/** @type {string} */ name) => args.includes(`--${name}`);
const value = (/** @type {string} */ name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const which = value('source') ?? 'all';
const sources = which === 'all' ? [...CORPORA] : [which];
const limit = Number(value('limit')) || Infinity;
const link = !flag('no-link');

const DIR = new URL('../.authority-links/', import.meta.url);
mkdirSync(DIR, { recursive: true });
const TRIED = new URL('tried.json', DIR);
const REPORT = new URL('report.json', DIR);
/** @type {Record<string, { reason: string, at: string }>} what past runs could not match, by persona id */
const tried = existsSync(TRIED) ? JSON.parse(readFileSync(TRIED, 'utf8')) : {};
/** @type {any[]} */
const report = existsSync(REPORT) ? JSON.parse(readFileSync(REPORT, 'utf8')).filter((/** @type {any} */ r) => !sources.includes(r.source)) : [];

const sql = postgres(/** @type {string} */ (DATABASE_URL));
const db = drizzle(sql, { schema });
try {
	for (const source of sources) {
		const records = (await corpusAuthors(source)).slice(0, limit);
		console.log(`${source}: ${records.length} authors`);
		const count = { linked: 0, already: 0, unlinked: 0, skipped: 0, nameless: 0 };
		let n = 0;
		for (const record of records) {
			n++;
			try {
				const r = await preimportOne(db, source, record, { link, skip: (id) => !flag('retry') && id in tried });
				if (!r) count.nameless++;
				else if (r.linked) {
					r.how === 'already' ? count.already++ : count.linked++;
					delete tried[r.id];
				} else if (r.skipped) count.skipped++;
				else {
					count.unlinked++;
					tried[r.id] = { reason: r.reason ?? 'none', at: new Date().toISOString().slice(0, 10) };
					report.push({ source, persona: r.id, name: r.name, years: record.authorYears ?? record.matchYears ?? '', reason: r.reason, candidates: r.candidates });
				}
			} catch (err) {
				console.error(`  ${record.author}: ${err instanceof Error ? err.message : err}`);
			}
			if (n % 50 === 0) {
				console.log(`  ${n}/${records.length}`, JSON.stringify(count));
				writeFileSync(TRIED, JSON.stringify(tried, null, 1));
				writeFileSync(REPORT, JSON.stringify(report, null, 1));
			}
		}
		console.log(`${source}: done`, JSON.stringify(count));
		writeFileSync(TRIED, JSON.stringify(tried, null, 1));
		writeFileSync(REPORT, JSON.stringify(report, null, 1));
	}
} finally {
	await sql.end();
}
