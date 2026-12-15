// Gives the texts of The Exegeezer that have a title in a non-Latin script and no English one the English the app's own import
// would have given them (see server/english.js): Wikidata's label, a machine translation where there is an ANTHROPIC_API_KEY,
// else a romanization. The title stays as it is; only title_english and title_english_from are set. Nothing else changes.
//
//   node scripts/backfill-title-english.mjs [--dry]
// Refuses to touch a database that is not on this computer. Safe to repeat: a text that has its English is left alone.
import dotenv from 'dotenv';
import { createServer } from 'vite';

dotenv.config();
const host = new URL(process.env.DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error(`Refusing: database host "${host}" is not local`);
const dry = process.argv.includes('--dry');

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
	const load = (/** @type {string} */ p) => vite.ssrLoadModule(p);
	const [{ db }, schema, exegeezer, { englishFields, scriptOf }] = await Promise.all([
		load('/src/lib/server/db/index.js'),
		load('/src/lib/server/db/schema.js'),
		load('/src/lib/server/exegeezer.js'),
		load('/src/lib/server/english.js')
	]);
	const { and, eq, isNull } = await import('drizzle-orm');
	const owner = await exegeezer.exegeezerId(db);
	if (!owner) throw new Error('The Exegeezer has no account here');
	const rows = await db
		.select({ id: schema.text_.id, title: schema.text_.title, details: schema.text_.importedDetails })
		.from(schema.text_)
		.where(and(eq(schema.text_.userId, owner), isNull(schema.text_.titleEnglish)));
	const todo = rows.filter((r) => scriptOf(r.title) !== 'latin');
	console.log(`${todo.length} texts of The Exegeezer have a title not in Latin letters and no English one`);
	const bySource = {};
	let done = 0;
	for (const r of todo) {
		const d = Array.isArray(r.details) ? r.details[0] : undefined;
		const fields = await englishFields({ ...(d ?? {}), title: r.title }).catch(() => ({}));
		if (!fields.titleEnglish || fields.titleEnglish === r.title) continue;
		bySource[fields.titleEnglishFrom] = (bySource[fields.titleEnglishFrom] ?? 0) + 1;
		console.log(`${r.title} -> ${fields.titleEnglish} (${fields.titleEnglishFrom})`);
		if (!dry) await db.update(schema.text_).set({ titleEnglish: fields.titleEnglish.slice(0, 300), titleEnglishFrom: fields.titleEnglishFrom || null }).where(eq(schema.text_.id, r.id));
		done++;
	}
	console.log(`${dry ? 'would set' : 'set'} ${done}`, bySource);
} finally {
	await vite.close();
	process.exit(0);
}
