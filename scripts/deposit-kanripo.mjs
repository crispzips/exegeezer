// Deposits Kanripo texts into The Exegeezer, the app's own repository: each is fetched through the Kanripo adapter, made into
// paragraphs and sections as the Load Text dialog makes them, and saved under The Exegeezer (public and published) with its
// authority personae as authors (and their years). It runs on the server's side, as a library would, with no sign-in.
//
//   node --max-old-space-size=8192 scripts/deposit-kanripo.mjs [--dry] [--large] [--size-order] <KR3k | KR3k0001 …>
//
//   a category (KR3k) or ids: the texts to deposit (a text The Exegeezer already holds is skipped, so a run can be repeated)
//   --dry         fetch and convert, report what would be saved, save nothing
//   --large       also the compendia the dialog refuses (over 5 MB stored)
//   --only-large  just those
//   --size-order  smallest first
// Refuses to touch a database that is not on this computer.
import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import { createServer } from 'vite';

dotenv.config();
const host = new URL(process.env.DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error(`Refusing: database host "${host}" is not local`);

const args = process.argv.slice(2);
const flag = (/** @type {string} */ f) => args.includes(f);
const targets = args.filter((a) => !a.startsWith('--'));
if (!targets.length) throw new Error('Say what to deposit: a category such as KR3k, or text ids.');

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
	const load = (/** @type {string} */ p) => vite.ssrLoadModule(p);
	const [{ db }, schema, texts, exegeezer, kanripo, utilities, { englishFields }] = await Promise.all([
		load('/src/lib/server/db/index.js'),
		load('/src/lib/server/db/schema.js'),
		load('/src/lib/server/texts.js'),
		load('/src/lib/server/exegeezer.js'),
		load('/src/lib/server/sources/kanripo.js'),
		Promise.all([load('/src/lib/utilities/cleanMarkdown.js'), load('/src/lib/utilities/splitParagraphs.js'), load('/src/lib/utilities/typedSections.js'), load('/src/lib/monocle/items.js')]),
		load('/src/lib/server/english.js')
	]);
	const [{ cleanMarkdown }, { splitParagraphs }, { bundleDangling }, { toItems, withFrontmatter }] = utilities;
	const { eq } = await import('drizzle-orm');
	const { toc } = { toc: JSON.parse(readFileSync('research/kanripo/toc.json', 'utf8')) };

	const exegeezerId = await exegeezer.exegeezerId(db);
	if (!exegeezerId) throw new Error('The Exegeezer has no account here: run scripts/seed-the-exegeezer.mjs');

	/** @type {string[]} */
	let ids = [];
	for (const t of targets) ids.push(...(/^KR\d[a-z]$/.test(t) ? toc.texts.filter((/** @type {any} */ x) => x.category === t).map((/** @type {any} */ x) => x.id) : [t]));
	const sizes = JSON.parse(readFileSync('src/lib/server/sources/kanripo-sizes.json', 'utf8'));
	const big = (/** @type {string} */ id) => (sizes[id] ?? 0) > 5000;
	ids = ids.filter((id) => id in sizes); // unpublished repositories have nothing to fetch
	if (flag('--only-large')) ids = ids.filter(big);
	else if (!flag('--large')) ids = ids.filter((id) => !big(id));
	if (flag('--size-order')) ids.sort((a, b) => sizes[a] - sizes[b]);

	let done = 0;
	let skipped = 0;
	const failed = [];
	for (const id of ids) {
		const started = Date.now();
		try {
			if (!flag('--dry') && (await exegeezer.holdsImport(db, exegeezerId, [{ source: 'Kanripo', sourceId: id }]))) {
				skipped++;
				console.log(`${id} already held`);
				continue;
			}
			const t = await kanripo.text(id, { allowLarge: flag('--large') || flag('--only-large') });
			if (!t.body.trim()) throw new Error('came back empty');
			/** @type {Record<string, string>} */
			const details = { importedAt: new Date().toISOString().slice(0, 10), sourceId: id };
			for (const [k, v] of Object.entries(t.details)) if (v) details[k] = v;
			// the English of the title and the authors, as an import in the app gets it (see server/english.js)
			Object.assign(details, await englishFields(details).catch(() => ({})));

			// paragraphs and sections as the Load Text dialog makes them for a new text
			let paragraphs = splitParagraphs(cleanMarkdown(t.body), true);
			if (paragraphs.some((/** @type {any} */ p) => p.level > 0) && paragraphs[0].level === 0) paragraphs = withFrontmatter(paragraphs);
			paragraphs = bundleDangling(paragraphs);
			const items = toItems(paragraphs.map((/** @type {any} */ p) => ({ ...p, id: crypto.randomUUID() })));
			const checked = texts.parseItems(items);
			if (!checked) throw new Error('its paragraphs were not accepted');
			const long = texts.tooLong(checked);
			if (long) throw new Error(long);
			const imported = texts.parseImportedDetails([details]);
			if (!imported) throw new Error('its details were not accepted');
			const seconds = ((Date.now() - started) / 1000).toFixed(0);

			if (flag('--dry')) {
				console.log(`${id} ${t.title}: ${items.length} items, ${(t.body.length / 1e6).toFixed(1)}M characters, authors ${details.author ?? '(none)'} [${details.authorYears ?? ''}] (${seconds}s)`);
				done++;
				continue;
			}
			const created = await texts.createText({ user: { id: exegeezerId } }, t.title, checked, 'public', null, imported, null, false);
			if (!created) throw new Error('refused as belonging to someone else');
			await db.update(schema.text_).set({ productionStatus: 'published', publishedAt: new Date() }).where(eq(schema.text_.id, created.id));
			done++;
			console.log(`${id} ${t.title}: saved ${items.length} items as ${created.id} (${seconds}s)`);
		} catch (e) {
			failed.push(id);
			console.log(`${id} FAILED: ${e instanceof Error ? e.message : e}`);
		}
	}
	console.log(`\n${done} ${flag('--dry') ? 'checked' : 'deposited'}, ${skipped} already held, ${failed.length} failed${failed.length ? `: ${failed.join(' ')}` : ''}`);
} finally {
	await vite.close();
	process.exit(0);
}
