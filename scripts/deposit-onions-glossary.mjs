// Deposits Onions's *A Shakespeare Glossary* (second edition, 1925) into The Exegeezer, the app's own repository, as a canonical text: a
// heading for each letter and a paragraph for each article (see onions-glossary.mjs, which reads the plain text of the HathiTrust copy
// from Ohio State, osu.32435009912122). Saved under The Exegeezer, PRIVATE (not published): the book is public domain in the US only
// (Onions died in 1965), and Google asks that its OCR not be re-hosted. It is deliberately saved with no `sourceId`, so that the app's
// "already stored here" lookup (storedCopy, which does not look at visibility) can never hand it to anyone.
//
//   node --max-old-space-size=4096 scripts/deposit-onions-glossary.mjs [--dry] [--replace] path/to/osu.txt
//
//   --dry      read and convert, report what would be saved, save nothing
//   --replace  a copy The Exegeezer already holds is made again and the old one removed (otherwise it is skipped)
// Refuses to touch a database that is not on this computer.
import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import { createServer } from 'vite';
import { markdown, parse } from './onions-glossary.mjs';

dotenv.config();
const host = new URL(process.env.DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error(`Refusing: database host "${host}" is not local`);

const args = process.argv.slice(2);
const flag = (/** @type {string} */ f) => args.includes(f);
const file = args.find((a) => !a.startsWith('--'));
if (!file) throw new Error('Give the path of the Ohio State text file (osu.32435009912122)');

const ID = 'osu.32435009912122';
const TITLE = 'A Shakespeare Glossary';
const body = markdown(parse(readFileSync(file, 'utf8')));
/** @type {Record<string, string>} */
const details = {
	source: 'HathiTrust Digital Library',
	sourceUrl: `https://babel.hathitrust.org/cgi/pt?id=${ID}`,
	title: TITLE,
	author: 'Charles Talbut Onions',
	authorYears: 'lived:1873..1965',
	published: '1925',
	publisher: 'Clarendon Press',
	identifier: `hathitrust:${ID}`,
	license: 'Public domain in the USA',
	rights:
		'Second edition, revised, Oxford, 1925. Public domain in the United States only (the author died in 1965), so kept private. Read from the OCR of the Ohio State University copy, digitized by Google, which asks that it not be re-hosted or redistributed, and set out as an article to a paragraph.',
	language: 'English',
	importedAt: new Date().toISOString().slice(0, 10)
};

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
	const load = (/** @type {string} */ p) => vite.ssrLoadModule(p);
	const [{ db }, schema, texts, exegeezer, utilities] = await Promise.all([
		load('/src/lib/server/db/index.js'),
		load('/src/lib/server/db/schema.js'),
		load('/src/lib/server/texts.js'),
		load('/src/lib/server/exegeezer.js'),
		Promise.all([load('/src/lib/utilities/cleanMarkdown.js'), load('/src/lib/utilities/splitParagraphs.js'), load('/src/lib/utilities/typedSections.js'), load('/src/lib/monocle/items.js')])
	]);
	const [{ cleanMarkdown }, { splitParagraphs }, { bundleDangling }, { toItems, withFrontmatter }] = utilities;
	const { eq, and, sql } = await import('drizzle-orm');

	const exegeezerId = await exegeezer.exegeezerId(db);
	if (!exegeezerId) throw new Error('The Exegeezer has no account here: run scripts/seed-the-exegeezer.mjs');
	// (storedCopy keys on sourceId, which this copy has not, so ask for it by its identifier)
	const [held] = await db
		.select({ id: schema.text_.id })
		.from(schema.text_)
		.where(and(eq(schema.text_.userId, exegeezerId), sql`${schema.text_.importedDetails} @> ${JSON.stringify([{ source: details.source, identifier: details.identifier }])}::jsonb`));
	if (held && !flag('--replace')) {
		console.log(`already held as ${held.id} (use --replace to make it again)`);
		process.exit(0);
	}

	let paragraphs = splitParagraphs(cleanMarkdown(body), true);
	if (paragraphs.some((/** @type {any} */ p) => p.level > 0) && paragraphs[0].level === 0) paragraphs = withFrontmatter(paragraphs);
	paragraphs = bundleDangling(paragraphs);
	const items = toItems(paragraphs.map((/** @type {any} */ p) => ({ ...p, id: crypto.randomUUID() })));
	const checked = texts.parseItems(items);
	if (!checked) throw new Error('its paragraphs were not accepted');
	const long = texts.tooLong(checked);
	if (long) throw new Error(long);
	const imported = texts.parseImportedDetails([details]);
	if (!imported) throw new Error('its details were not accepted');
	const headings = paragraphs.filter((/** @type {any} */ p) => p.level > 0).length;
	const entries = paragraphs.length - headings;

	if (flag('--dry')) {
		console.log(`${TITLE}: ${items.length} items (${headings} headings, ${entries} entries), author ${details.author}${held ? `, already held as ${held.id}` : ''}`);
		process.exit(0);
	}
	const created = await texts.createText({ user: { id: exegeezerId } }, TITLE, checked, 'private', null, imported, null, false);
	if (!created) throw new Error('refused as belonging to someone else');
	if (held) {
		await db.delete(schema.text_).where(and(eq(schema.text_.id, held.id), eq(schema.text_.userId, exegeezerId)));
		console.log(`removed the older copy ${held.id}`);
	}
	console.log(`${TITLE}: saved ${items.length} items (${headings} headings, ${entries} entries) as ${created.id}`);
} finally {
	await vite.close();
	process.exit(0);
}
