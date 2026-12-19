// Deposits plays from DraCor (the Drama Corpora Project) into The Exegeezer, the app's own repository: each is fetched through the
// DraCor adapter (one request to DraCor's API, a second apart), made into paragraphs and sections as the Load Text dialog makes
// them, and saved under The Exegeezer (public and published) with its author's authority persona as author. After that the app
// serves the play from its own copy and never asks DraCor for it again (a play anyone imports is deposited that way anyway; this
// script fills in a whole corpus at once). It runs on the server's side, as a library would, with no sign-in.
//
//   node --max-old-space-size=8192 scripts/deposit-dracor.mjs [--dry] [--replace] <play or corpus …>
//
//   a play:    its DraCor address, "corpus/playname" (ger/lessing-nathan-der-weise)
//   a corpus:  its name alone (ger, shake, rus: see dracor.org), every play of it
//   --dry      fetch and convert, report what would be saved, save nothing
//   --replace  a play The Exegeezer already holds is made again and the old copy removed (otherwise it is skipped)
//   --plain    leave out the characters: speeches stay unassigned paragraphs (otherwise each play's characters are made, as The
//              Exegeezer's, and each speech paragraph is linked to its speaker, where the play's TEI names exactly one)
// Refuses to touch a database that is not on this computer.
import dotenv from 'dotenv';
import { createServer } from 'vite';

dotenv.config();
const host = new URL(process.env.DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host))
	throw new Error(`Refusing: database host "${host}" is not local`);

const args = process.argv.slice(2);
const flag = (/** @type {string} */ f) => args.includes(f);
const wanted = args.filter((a) => !a.startsWith('--'));
if (!wanted.length) throw new Error('Say which plays to deposit: their DraCor addresses (ger/lessing-nathan-der-weise), or a corpus (ger).');

const vite = await createServer({
	server: { middlewareMode: true },
	appType: 'custom',
	logLevel: 'error'
});
try {
	const load = (/** @type {string} */ p) => vite.ssrLoadModule(p);
	const [{ db }, schema, texts, exegeezer, dracor, utilities, { englishFields }, playCast, dracorCast] =
		await Promise.all([
			load('/src/lib/server/db/index.js'),
			load('/src/lib/server/db/schema.js'),
			load('/src/lib/server/texts.js'),
			load('/src/lib/server/exegeezer.js'),
			load('/src/lib/server/sources/dracor.js'),
			Promise.all([
				load('/src/lib/utilities/cleanMarkdown.js'),
				load('/src/lib/utilities/splitParagraphs.js'),
				load('/src/lib/utilities/typedSections.js'),
				load('/src/lib/monocle/items.js')
			]),
			load('/src/lib/server/english.js'),
			load('/src/lib/server/playCast.js'),
			load('/src/lib/server/sources/dracor-cast.js')
		]);
	const [{ cleanMarkdown }, { splitParagraphs }, { bundleDangling }, { toItems, withFrontmatter }] =
		utilities;
	const { eq, and } = await import('drizzle-orm');

	const exegeezerId = await exegeezer.exegeezerId(db);
	if (!exegeezerId)
		throw new Error('The Exegeezer has no account here: run scripts/seed-the-exegeezer.mjs');

	// a corpus is all its plays, in the catalogue's order
	const catalogue = (await import('node:fs')).readFileSync(new URL('../src/lib/server/sources/dracor-catalog.json', import.meta.url), 'utf8');
	const corpora = JSON.parse(catalogue);
	const ids = wanted.flatMap((w) => {
		if (w.includes('/')) return [w];
		const c = corpora.find((/** @type {any} */ c) => c.corpus.name === w);
		if (!c) throw new Error(`There is no DraCor corpus "${w}".`);
		return c.plays.map((/** @type {any} */ p) => `${w}/${p[0]}`);
	});
	let done = 0;
	const failed = [];
	for (const id of ids) {
		const started = Date.now();
		/** @type {string[]} */
		let madeCharacters = [];
		// a second between plays: DraCor publishes no rate limit, so none is tested
		await new Promise((r) => setTimeout(r, 1000));
		try {
			const held = await exegeezer.storedCopy(db, 'DraCor', id);
			if (held && !flag('--replace')) {
				console.log(`${id} already held as ${held.id} (use --replace to make it again)`);
				continue;
			}
			const t = await dracor.text(id);
			if (!t.body.trim()) throw new Error('came back empty');
			/** @type {Record<string, string>} */
			const details = { importedAt: new Date().toISOString().slice(0, 10), sourceId: id };
			for (const [k, v] of Object.entries(t.details)) if (v) details[k] = v;
			Object.assign(details, await englishFields(details).catch(() => ({})));

			let paragraphs = splitParagraphs(cleanMarkdown(t.body), true);
			if (paragraphs.some((/** @type {any} */ p) => p.level > 0) && paragraphs[0].level === 0)
				paragraphs = withFrontmatter(paragraphs);
			paragraphs = bundleDangling(paragraphs);
			// each speech paragraph is given its speaker (a character of The Exegeezer's), unless asked not to; if the speeches cannot
			// be matched one to one with the TEI's, the play is deposited plain and says so
			let voicing = '';
			if (!flag('--plain')) {
				const { characters, speakers } = await dracor.cast(id);
				const ids = flag('--dry')
					? new Map(characters.map((/** @type {any} */ c) => [c.id, crypto.randomUUID()]))
					: await playCast.makeCast(db, exegeezerId, t.title, characters);
				madeCharacters = [...ids.values()];
				const voiced = dracorCast.voiceSpeeches(paragraphs, speakers, ids);
				if (voiced) {
					paragraphs = voiced.items;
					voicing = `, ${characters.length} characters, ${voiced.voiced} of ${voiced.speeches} speeches voiced (${voiced.shared} shared by several)`;
				} else {
					if (!flag('--dry')) await playCast.dropUnused(db, madeCharacters);
					madeCharacters = [];
					voicing = ', speeches could not be matched to the TEI so left plain';
				}
			}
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
					`${id} ${t.title}: ${items.length} items, ${(t.body.length / 1e6).toFixed(1)}M characters, author ${details.author ?? '(none)'}${held ? ', already held as ' + held.id : ''}${voicing} (${seconds}s)`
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
			// the whole cast appears in the play, those who speak a paragraph alone and those who do not
			if (madeCharacters.length)
				await db
					.insert(schema.characterText)
					.values(madeCharacters.map((characterId) => ({ characterId, textId: created.id })))
					.onConflictDoNothing();
			await db
				.update(schema.text_)
				.set({ productionStatus: 'published', publishedAt: new Date() })
				.where(eq(schema.text_.id, created.id));
			if (held) {
				// the older copy goes, so The Exegeezer holds one, and its characters with it
				const oldCast = await playCast.castOf(db, held.id);
				await db
					.delete(schema.text_)
					.where(and(eq(schema.text_.id, held.id), eq(schema.text_.userId, exegeezerId)));
				await playCast.dropUnused(db, oldCast);
				console.log(`${id} removed the older copy ${held.id}`);
			}
			done++;
			console.log(`${id} ${t.title}: saved ${items.length} items as ${created.id}${voicing} (${seconds}s)`);
		} catch (e) {
			if (madeCharacters.length) await playCast.dropUnused(db, madeCharacters).catch(() => {});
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
