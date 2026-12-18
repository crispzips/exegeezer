import { fetchSource } from '#lib/server/sources/http.js';
import { modernize as modern } from '#lib/server/modernize.js';

const WIKIPEDIA = 'https://en.wikipedia.org';
const KEPT = 20000;
/** what has already been asked (term to the title of its article, or null), so that nothing is asked twice */
export const TITLES = /** @type {Map<string, string | null>} */ (new Map());

/** @template T @param {Map<string, T>} map @param {string} key @param {T} value */
function keep(map, key, value) {
	if (map.size >= KEPT) map.delete(map.keys().next().value ?? '');
	map.set(key, value);
}

/** Ask Wikipedia which of the terms (at most 50) are titles of articles, following redirects. @param {string[]} terms */
export async function lookUp(terms) {
	const query = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'pageprops', ppprop: 'disambiguation', titles: terms.map(modern).join('|') });
	const data = (await fetchSource(`${WIKIPEDIA}/w/api.php?${query}`, { label: 'Wikipedia' }))?.query ?? {};
	const step = (/** @type {{ from: string, to: string }[] | undefined} */ list) => new Map((list ?? []).map((r) => [r.from, r.to]));
	const normalized = step(data.normalized);
	const redirects = step(data.redirects);
	// (a page listing several meanings is not an article on the term)
	const articles = new Set((data.pages ?? []).filter((/** @type {any} */ p) => !p.missing && !p.invalid && p.ns === 0 && !(p.pageprops && 'disambiguation' in p.pageprops)).map((/** @type {any} */ p) => p.title));
	for (const term of terms) {
		let title = normalized.get(modern(term)) ?? modern(term);
		title = redirects.get(title) ?? title;
		keep(TITLES, term, articles.has(title) ? title : null);
	}
}

