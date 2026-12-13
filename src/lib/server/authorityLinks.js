import { wikidata, claimYear, yearsFitLife, scriptOf } from '#lib/server/english.js';
import { sleep } from '#lib/server/sources/http.js';

/**
 * Links for authority personae: the Wikidata item of a real author, and from it the VIAF and ORCID ids. A link is made only
 * when it is confident (see `choose`); anything doubtful stays unlinked, with the reason, to be settled by hand.
 */

/** the Wikidata language codes of the scripts, for searching a name in the language it is written in */
const SCRIPT_LANG = /** @type {Record<string, string>} */ ({ han: 'zh', arabic: 'ar', hebrew: 'he', greek: 'el', indic: 'sa' });

/** lower case, without accents, vowel marks or the apostrophes of transliteration, so "Asvaghosa" is "Aśvaghoṣa" @param {string} s */
export const fold = (s) => s.normalize('NFD').replace(/[̀-ًͯ-ْـ]/g, '').replace(/[ʿʾʻʼ'’‘`]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * @typedef {{ qid: string, label: string, matched: boolean, human: boolean, born: number | null, died: number | null, sitelinks: number, viaf: string | null, orcid: string | null }} Candidate
 * `matched`: the name (or its English form) is exactly the item's label or alias, in the language searched
 * @typedef {{ status: 'linked', candidate: Candidate, how: string } | { status: 'unlinked', reason: 'none' | 'no-fit' | 'ambiguous' | 'unknown-years', candidates: Candidate[] }} Choice
 */

/** a person born after this year is not an author of the texts in the corpora, unless the source's years say so */
const LATEST_BORN = 1900;

/**
 * Which of the candidates is the author, if one clearly is. Pure. Only a human whose name matches exactly counts. With years
 * from the source, the one whose dates fit them (and there must be exactly one); without, the one such human, or the one far
 * the most written about on Wikidata (at least 20 sitelinks, five times the next's).
 * @param {Candidate[]} candidates @param {import('#lib/personaYears.js').YearRange[]} years
 * @returns {Choice}
 */
export function choose(candidates, years) {
	const pool = candidates.filter((c) => c.matched && c.human);
	if (!pool.length) return { status: 'unlinked', reason: 'none', candidates };
	const known = years.some((r) => /^-?\d{4}$/.test(r.from) || /^-?\d{4}$/.test(r.to));
	if (known) {
		// dates must be there to fit: an item with none cannot be told from another of the name
		const fit = pool.filter((c) => (c.born !== null || c.died !== null) && yearsFitLife(c.born, c.died, years));
		if (fit.length === 1) return { status: 'linked', candidate: fit[0], how: 'name and years' };
		return { status: 'unlinked', reason: fit.length ? 'ambiguous' : 'no-fit', candidates: pool };
	}
	const era = pool.filter((c) => c.born === null || c.born <= LATEST_BORN);
	if (era.length === 1) return { status: 'linked', candidate: era[0], how: 'the only person of the name' };
	if (era.length > 1) {
		const ranked = [...era].sort((a, b) => b.sitelinks - a.sitelinks);
		if (ranked[0].sitelinks >= 20 && ranked[0].sitelinks >= 5 * ranked[1].sitelinks) return { status: 'linked', candidate: ranked[0], how: 'by far the best known of the name' };
		return { status: 'unlinked', reason: 'unknown-years', candidates: era };
	}
	return { status: 'unlinked', reason: 'no-fit', candidates: pool };
}

/**
 * The names to search for: the persona's name (a name with another in parentheses, as OpenITI gives them, is searched as
 * each), and its English form, each in the language it is written in.
 * @param {string} name @param {string} [english] @returns {{ text: string, lang: string }[]}
 */
export function searchNames(name, english) {
	/** @type {{ text: string, lang: string }[]} */
	const out = [];
	const add = (/** @type {string} */ text) => {
		const t = text.trim();
		if (!t || out.some((o) => fold(o.text) === fold(t))) return;
		out.push({ text: t, lang: SCRIPT_LANG[scriptOf(t)] ?? 'en' });
	};
	for (const part of name.split(/\s*[()]\s*/)) add(part);
	if (english) add(english);
	return out;
}

/** @param {any} claims @param {string} prop @returns {string | null} */
const stringClaim = (claims, prop) => {
	const v = claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
	return typeof v === 'string' && v.trim() ? v.trim() : null;
};

/** items with these classes are people for our purposes: human, and human of disputed existence */
const HUMAN = new Set(['Q5', 'Q21070568']);

/** the pause between requests, so a long run stays polite to Wikidata */
const PAUSE_MS = 250;

/**
 * The Wikidata items that might be this author: those that have the name as a label or alias.
 * @param {{ name: string, english?: string }} about
 * @returns {Promise<Candidate[]>}
 */
export async function candidatesFor({ name, english }) {
	const names = searchNames(name, english);
	/** @type {Set<string>} */
	const ids = new Set();
	for (const n of names) {
		const found = await wikidata({ action: 'wbsearchentities', search: n.text, language: n.lang, uselang: 'en', type: 'item', limit: '10' });
		await sleep(PAUSE_MS);
		for (const r of /** @type {any[]} */ (found?.search ?? [])) {
			const hit = [r?.match?.text, r?.label].some((t) => typeof t === 'string' && fold(t) === fold(n.text));
			if (hit && /^Q\d+$/.test(String(r.id))) ids.add(String(r.id));
		}
	}
	if (!ids.size) return [];
	const list = [...ids].slice(0, 20);
	const got = await wikidata({ action: 'wbgetentities', ids: list.join('|'), props: 'claims|labels|sitelinks', languages: 'en' });
	await sleep(PAUSE_MS);
	return list.map((qid) => {
		const e = got?.entities?.[qid];
		const classes = /** @type {any[]} */ (e?.claims?.P31 ?? []).map((c) => c?.mainsnak?.datavalue?.value?.id);
		return {
			qid,
			label: e?.labels?.en?.value ?? '',
			matched: true,
			human: classes.some((c) => HUMAN.has(c)),
			born: claimYear(e?.claims?.P569?.[0]),
			died: claimYear(e?.claims?.P570?.[0]),
			sitelinks: Object.keys(e?.sitelinks ?? {}).length,
			viaf: stringClaim(e?.claims, 'P214'),
			orcid: stringClaim(e?.claims, 'P496')
		};
	});
}

/**
 * The links for an author given by Wikidata item alone (a person already settled by hand): the same fields, from the item.
 * @param {string} qid @returns {Promise<Candidate | null>}
 */
export async function candidateById(qid) {
	const got = await wikidata({ action: 'wbgetentities', ids: qid, props: 'claims|labels|sitelinks', languages: 'en' });
	await sleep(PAUSE_MS);
	const e = got?.entities?.[qid];
	if (!e || e.missing !== undefined) return null;
	return { qid, label: e?.labels?.en?.value ?? '', matched: true, human: true, born: claimYear(e?.claims?.P569?.[0]), died: claimYear(e?.claims?.P570?.[0]), sitelinks: Object.keys(e?.sitelinks ?? {}).length, viaf: stringClaim(e?.claims, 'P214'), orcid: stringClaim(e?.claims, 'P496') };
}

/**
 * Find an author on Wikidata: the confident match, or why there is none.
 * @param {{ name: string, english?: string, years: import('#lib/personaYears.js').YearRange[] }} about
 * @returns {Promise<Choice>}
 */
export async function findAuthority(about) {
	return choose(await candidatesFor(about), about.years);
}
