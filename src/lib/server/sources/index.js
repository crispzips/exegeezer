import { SourceError, getContact } from './http.js';
import { OPEN_SOURCES, HUMAN_SOURCES } from './catalog.js';
import LANGUAGES from './source-languages.json' with { type: 'json' };
import * as internetArchive from './internetArchive.js';
import * as wikisource from './wikisource.js';
import * as poetrydb from './poetrydb.js';
import * as wikibooks from './wikibooks.js';
import * as federalRegister from './federalRegister.js';
import * as ecfr from './ecfr.js';
import * as pubmed from './pubmed.js';
import * as devdocs from './devdocs.js';
import * as markdownDocs from './markdownDocs.js';
import * as cairn from './cairn.js';
import * as datasworn from './datasworn.js';
import * as perseus from './perseus.js';
import * as openiti from './openiti.js';
import * as suttacentral from './suttacentral.js';
import * as kanripo from './kanripo.js';
import * as gretil from './gretil.js';
import * as sarit from './sarit.js';
import * as gutenberg from './gutenberg.js';
import * as standardEbooks from './standard-ebooks.js';
import * as hathitrust from './hathitrust.js';
import * as zenodo from './zenodo.js';
import * as arxiv from './arxiv.js';
import * as wellcome from './wellcome.js';
import * as eebo from './eebo.js';
import * as dracor from './dracor.js';
import { englishFields } from '../english.js';
import { winnow } from './years.js';

export { OPEN_SOURCES, HUMAN_SOURCES, SourceError };

/** @typedef {{ id: string, title: string, author: string | null, detail: string, url: string, tooBig?: boolean, years?: [number, number] }} SourceResult */
/* `years`: the first and last year the text dates from, where the source says (so a search can be narrowed to a period whatever the source); a result without it is not dated */
/* `tooBig`: the text cannot be imported (the detail says why), so the dialog shows it with its Import button and tick box switched off */
/**
 * What an adapter gives back for one text. `details` is the rights and publication information that came with it
 * (stored with the text as imported details); all its values are plain strings and any may be empty.
 * @typedef {{ title: string, notes: string[], body: string, details: { source: string, sourceUrl: string, title: string, author?: string, authorYears?: string, published?: string, publisher?: string, citation?: string, identifier?: string, license?: string, rights?: string, language?: string } }} SourceText
 */

/** @typedef {{ wholeOnly?: boolean, language?: string, from?: number, to?: number }} SearchOptions */

/** @type {Record<string, { search: (q: string, options?: SearchOptions) => Promise<SourceResult[]>, text: (id: string) => Promise<SourceText> }>} */
const ADAPTERS = { 'internet-archive': internetArchive, wikisource, poetrydb, wikibooks, 'federal-register': federalRegister, ecfr, pubmed, devdocs, 'markdown-docs': markdownDocs, cairn, datasworn, perseus, openiti, suttacentral, kanripo, gretil, sarit, gutenberg, 'standard-ebooks': standardEbooks, hathitrust, zenodo, arxiv, wellcome, eebo, dracor };

/**
 * The sources, each with whether it can be used on this server right now.
 * @returns {Promise<(import('./catalog.js').OpenSource & { languages: string[], available: boolean, unavailableReason?: string })[]>}
 */
export async function listOpenSources() {
	const hasContact = !!(await getContact()).trim();
	const all = OPEN_SOURCES.map((s) => ({ ...s, languages: /** @type {Record<string, string[]>} */ (LANGUAGES)[s.id] ?? [] }));
	return all.map((s) => (s.needsContact && !hasContact ? { ...s, available: false, unavailableReason: `${s.name} asks automated clients to identify their operator. Set SOURCES_CONTACT (an email or web address) on the server to turn it on.` } : { ...s, available: true }));
}

/** @param {string} source */
async function adapter(source) {
	const a = Object.hasOwn(ADAPTERS, source) ? ADAPTERS[source] : null;
	if (!a) throw new SourceError(404, 'There is no such source.');
	if (OPEN_SOURCES.find((s) => s.id === source)?.needsContact && !(await getContact()).trim()) {
		throw new SourceError(503, 'This source is switched off until the server has a SOURCES_CONTACT set.');
	}
	return a;
}

/**
 * The languages a source's texts can be narrowed to, with how many texts each has (empty for a source that does not say).
 * @param {string} source
 * @returns {Promise<{ language: string, texts: number }[]>}
 */
export async function sourceLanguages(source) {
	const a = /** @type {{ languages?: () => Promise<{ language: string, texts: number }[]> }} */ (await adapter(source));
	return a.languages ? a.languages() : [];
}

/**
 * @param {string} source @param {string} query
 * @param {SearchOptions} [options] wholeOnly: complete works only, not single chapters or parts (only sources that list parts act on it);
 * language: only texts in that language (only sources that know their texts' languages act on it);
 * from, to: only texts from these years. A source that can search by date is asked to; the results of every source are then
 * narrowed by the years they carry, and a result that has none is kept (its date is not known, so it is not ruled out)
 */
export async function searchSource(source, query, options = {}) {
	const q = query.trim().slice(0, 200);
	if (!q) throw new SourceError(400, 'Type something to search for.');
	const found = await (await adapter(source)).search(q, options);
	return winnow(found, options.from, options.to);
}

/** the name a source's texts carry in their details @param {string} source */
export const sourceName = (source) => OPEN_SOURCES.find((s) => s.id === source)?.name ?? null;

/**
 * A whole text as Markdown for the Load Text preview. Its own sections are the top-level headers: the title is
 * not one (it is returned apart, to name the text), and neither is a line crediting the source (that is in `details`).
 * @param {string} source @param {string} id
 */
export async function fetchSourceText(source, id) {
	if (!id || id.length > 400) throw new SourceError(400, 'Choose a text to import.');
	const t = await (await adapter(source)).text(id);
	if (!t.body.trim()) throw new SourceError(422, 'That text came back empty.');
	/** @type {Record<string, string>} */
	const details = { importedAt: new Date().toISOString().slice(0, 10), sourceId: id };
	for (const [k, v] of Object.entries(t.details)) if (v) details[k] = v;
	// the English versions of the title and authors, beside the originals (a failure only leaves them out)
	Object.assign(details, await englishFields(details).catch(() => ({})));
	return {
		title: t.title.replace(/\s+/g, ' ').trim(),
		sourceName: t.details.source,
		notes: t.notes,
		details,
		markdown: t.body
	};
}
