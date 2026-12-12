import { fetchSource } from './http.js';

/**
 * Where the Perseus texts live as files. The Perseus Digital Library and Open Greek and Latin publish each text as one TEI XML
 * file in a GitHub repository, at `data/<text group>/<work>/<text group>.<work>.<version>.xml`. GitHub lists a whole
 * repository's files in one request; this keeps that list (which texts have a file, where, and how big) so a text
 * can be fetched with a single request, and so a browser can show what is there.
 *
 * Other texts in the catalogue (the Talmud and the Hebrew Bible, Perseus's "perslit" collection, some Latin) are not in any
 * repository found; they have no file in this index and are fetched from the Scaife Viewer instead.
 */

/** in order: where a text is in more than one, the first one has it */
const REPOSITORIES = [
	'PerseusDL/canonical-greekLit',
	'PerseusDL/canonical-latinLit',
	'OpenGreekAndLatin/First1KGreek',
	'OpenGreekAndLatin/csel-dev', // Latin church writers
	'OpenGreekAndLatin/Latin',
	'PerseusDL/canonical-engLit', // Renaissance and early modern English
	'PerseusDL/canonical-farsiLit',
	'PerseusDL/canonical-pdlpsci', // political science
	'hlapin/ancJewLitCTS' // the Talmud (Dicta, Vilna edition) and the Hebrew Bible (Leningrad); a personal repository, not updated since 2017
];
const INDEX_TTL_MS = 12 * 60 * 60 * 1000;
const FILE = /^data\/[^/]+\/[^/]+\/([^/]+\.[^/]+\.[^/]+)\.xml$/;

/** @typedef {{ repository: string, path: string, size: number, url: string }} TextFile */

/** @type {{ at: number, files: Map<string, TextFile> } | null} */
let index = null;
/** @type {Promise<Map<string, TextFile>> | null} */
let loading = null;

/** @param {string} repository @returns {Promise<TextFile[]>} */
async function listRepository(repository) {
	const data = await fetchSource(`https://api.github.com/repos/${repository}/git/trees/HEAD?recursive=1`, { maxBytes: 10_000_000, timeoutMs: 40000, label: 'GitHub' });
	if (!Array.isArray(data?.tree) || data.truncated) throw new Error('incomplete file list');
	/** @type {TextFile[]} */
	const out = [];
	for (const t of data.tree) {
		if (t.type !== 'blob' || !FILE.test(t.path) || /\/__/.test(t.path)) continue;
		out.push({ repository, path: t.path, size: Number(t.size) || 0, url: `https://raw.githubusercontent.com/${repository}/HEAD/${t.path}` });
	}
	return out;
}

/**
 * Every text file, by the text's CTS name without its namespace (`tlg0059.tlg002.perseus-grc2`).
 * Empty when GitHub cannot be asked (it limits anonymous clients), so texts come from the Scaife Viewer instead.
 * @returns {Promise<Map<string, TextFile>>}
 */
export async function fileIndex() {
	if (index && Date.now() - index.at < INDEX_TTL_MS) return index.files;
	loading ??= (async () => {
		/** @type {Map<string, TextFile>} */
		const files = new Map();
		try {
			for (const repository of REPOSITORIES) {
				for (const f of await listRepository(repository)) {
					const key = /** @type {RegExpExecArray} */ (FILE.exec(f.path))[1];
					if (!files.has(key)) files.set(key, f);
				}
			}
			index = { at: Date.now(), files };
		} catch {
			// a partial list is not kept; try again next time
			return index?.files ?? new Map();
		} finally {
			loading = null;
		}
		return files;
	})();
	return loading;
}

/** @param {string} urn `urn:cts:greekLit:tlg0059.tlg002.perseus-grc2` @returns {Promise<TextFile | null>} */
export async function fileFor(urn) {
	return (await fileIndex()).get(urn.split(':')[3] ?? '') ?? null;
}
