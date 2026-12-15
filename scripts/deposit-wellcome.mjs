// Deposits Wellcome Collection books into The Exegeezer, the app's own repository: each is fetched through the Wellcome adapter,
// made into paragraphs and sections as the Load Text dialog makes them, and saved under The Exegeezer (public and published) with
// its author's authority persona as author. It runs on the server's side, as a library would, with no sign-in.
//
//   node --max-old-space-size=8192 scripts/deposit-wellcome.mjs [--dry] [--replace] <work id …>
//
//   a work id: the eight characters in a wellcomecollection.org/works/ address (Gray's Anatomy, 1867: wfvttd2h)
//   --dry      fetch and convert, report what would be saved, save nothing
//   --replace  a book The Exegeezer already holds is made again and the old copy removed (otherwise it is skipped)
// Refuses to touch a database that is not on this computer.
import dotenv from 'dotenv';
import { createServer } from 'vite';

dotenv.config();
const host = new URL(process.env.DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host))
	throw new Error(`Refusing: database host "${host}" is not local`);

const args = process.argv.slice(2);
const flag = (/** @type {string} */ f) => args.includes(f);
const ids = args.filter((a) => !a.startsWith('--'));
if (!ids.length) throw new Error('Say which works to deposit: their Wellcome ids.');

const vite = await createServer({
	server: { middlewareMode: true },
	appType: 'custom',
	logLevel: 'error'
});
try {
	const load = (/** @type {string} */ p) => vite.ssrLoadModule(p);
	const [{ db }, schema, texts, exegeezer, wellcome, utilities, { englishFields }] =
		await Promise.all([
			load('/src/lib/server/db/index.js'),
			load('/src/lib/server/db/schema.js'),
			load('/src/lib/server/texts.js'),
			load('/src/lib/server/exegeezer.js'),
			load('/src/lib/server/sources/wellcome.js'),
			Promise.all([
				load('/src/lib/utilities/cleanMarkdown.js'),
				load('/src/lib/utilities/splitParagraphs.js'),
				load('/src/lib/utilities/typedSections.js'),
				load('/src/lib/monocle/items.js')
			]),
			load('/src/lib/server/english.js')
		]);
	const [{ cleanMarkdown }, { splitParagraphs }, { bundleDangling }, { toItems, withFrontmatter }] =
		utilities;
	const { eq, and } = await import('drizzle-orm');

	const exegeezerId = await exegeezer.exegeezerId(db);
	if (!exegeezerId)
		throw new Error('The Exegeezer has no account here: run scripts/seed-the-exegeezer.mjs');

	let done = 0;
	const failed = [];
	for (const id of ids) {
		const started = Date.now();
		try {
			const held = await exegeezer.storedCopy(db, 'Wellcome Collection', id);
			if (held && !flag('--replace')) {
				console.log(`${id} already held as ${held.id} (use --replace to make it again)`);
				continue;
			}
			const t = await wellcome.text(id);
			if (!t.body.trim()) throw new Error('came back empty');
			/** @type {Record<string, string>} */
			const details = { importedAt: new Date().toISOString().slice(0, 10), sourceId: id };
			for (const [k, v] of Object.entries(t.details)) if (v) details[k] = v;
			Object.assign(details, await englishFields(details).catch(() => ({})));

			let paragraphs = splitParagraphs(cleanMarkdown(t.body), true);
			if (paragraphs.some((/** @type {any} */ p) => p.level > 0) && paragraphs[0].level === 0)
				paragraphs = withFrontmatter(paragraphs);
			paragraphs = bundleDangling(paragraphs);
			const items = toItems(
				paragraphs.map((/** @type {any} */ p) => ({ ...p, id: crypto.randomUUID() }))
			);
			const checked = texts.parseItems(items);
			if (!checked) throw new Error('its paragraphs were not accepted');
			const long = texts.tooLong(checked);
			if (long) throw new Error(long);
			const imported = texts.parseImportedDetails([details]);
			if (!imported) throw new Error('its details were not accepted');
			const seconds = ((Date.now() - started) / 1000).toFixed(0);

			if (flag('--dry')) {
				console.log(
					`${id} ${t.title}: ${items.length} items, ${(t.body.length / 1e6).toFixed(1)}M characters, author ${details.author ?? '(none)'}${held ? ', already held as ' + held.id : ''} (${seconds}s)`
				);
				done++;
				continue;
			}
			const created = await texts.createText(
				{ user: { id: exegeezerId } },
				t.title,
				checked,
				'public',
				null,
				imported,
				null,
				false
			);
			if (!created) throw new Error('refused as belonging to someone else');
			await db
				.update(schema.text_)
				.set({ productionStatus: 'published', publishedAt: new Date() })
				.where(eq(schema.text_.id, created.id));
			if (held) {
				// the older copy goes, so The Exegeezer holds one
				await db
					.delete(schema.text_)
					.where(and(eq(schema.text_.id, held.id), eq(schema.text_.userId, exegeezerId)));
				console.log(`${id} removed the older copy ${held.id}`);
			}
			done++;
			console.log(`${id} ${t.title}: saved ${items.length} items as ${created.id} (${seconds}s)`);
		} catch (e) {
			failed.push(id);
			console.log(`${id} FAILED: ${e instanceof Error ? e.message : e}`);
		}
	}
	console.log(
		`\n${done} ${flag('--dry') ? 'checked' : 'deposited'}, ${failed.length} failed${failed.length ? `: ${failed.join(' ')}` : ''}`
	);
} finally {
	await vite.close();
	process.exit(0);
}
