import { error, json } from '@sveltejs/kit';
import { fetchSource } from '#lib/server/sources/http.js';
import { isAdvanced } from '#lib/server/wordAges.js';
import { modernize as modern } from '#lib/server/modernize.js';

const WIKIPEDIA = 'https://en.wikipedia.org';
/** the most terms in one request */
const MOST = 200;
const KEPT = 20000;
/** what has already been asked, so that nothing is asked twice */
const NOUNS = /** @type {Map<string, string[]>} */ (new Map());
const TITLES = /** @type {Map<string, string | null>} */ (new Map());
const CARDS = /** @type {Map<string, object>} */ (new Map());

/** @template T @param {Map<string, T>} map @param {string} key @param {T} value */
function keep(map, key, value) {
	if (map.size >= KEPT) map.delete(map.keys().next().value ?? '');
	map.set(key, value);
}

/**
 * Whether Datamuse's parts of speech make the word a noun: noun comes first among them (commonest first), or the word follows a
 * determiner and can be one. A capital `N` (a form of a noun) counts for a plural only: Datamuse gives it to "died" too.
 * @param {string} word @param {boolean} det
 */
async function isNoun(word, det) {
	let tags = NOUNS.get(word);
	if (!tags) {
		const rows = await fetchSource(`https://api.datamuse.com/words?sp=${encodeURIComponent(modern(word))}&md=p&max=1`, { timeoutMs: 6000, label: 'Datamuse' });
		tags = /** @type {string[]} */ ((rows?.[0]?.tags ?? []).filter((/** @type {string} */ t) => ['n', 'N', 'v', 'adj', 'adv', 'u'].includes(t)));
		keep(NOUNS, word, tags);
	}
	const noun = (/** @type {string | undefined} */ t) => t === 'n' || (t === 'N' && word.endsWith('s'));
	return det ? tags.some(noun) : noun(tags[0]);
}

/** Ask Wikipedia which of the terms (at most 50) are titles of articles, following redirects. @param {string[]} terms */
async function lookUp(terms) {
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

/** Which terms are nouns with articles: `{ terms: [{ term, proper, det }] }` to `{ titles: { term: title | null } }`. A term that could not be checked is left out. */
export async function POST({ request, locals }) {
	if (!locals.user) error(401, 'Sign in to use Wikipedia');
	const body = await request.json().catch(() => null);
	if (!Array.isArray(body?.terms) || body.terms.length > MOST) error(400, `At most ${MOST} terms`);
	const asked = /** @type {{ term: string, proper: boolean, det: boolean }[]} */ (body.terms.filter((/** @type {any} */ t) => typeof t?.term === 'string' && t.term.length <= 100 && /^[\p{L}\p{M}'’ -]+$/u.test(t.term)));
	/** @type {Record<string, string | null>} */
	const titles = {};
	/** @type {string[]} */
	const wanted = [];
	let next = 0;
	let failed = false;
	// eight at a time
	await Promise.all(
		Array.from({ length: 8 }, async () => {
			while (next < asked.length) {
				const { term, proper, det } = asked[next++];
				// only words learned late are looked up (names always are)
				if (!proper && !isAdvanced(modern(term))) {
					titles[term] = null;
					continue;
				}
				try {
					if (proper || (await isNoun(modern(term).split(' ').pop() ?? '', det))) wanted.push(term);
					else titles[term] = null;
				} catch {
					failed = true;
				}
			}
		})
	);
	const unknown = wanted.filter((t) => !TITLES.has(t));
	try {
		for (let i = 0; i < unknown.length; i += 50) await lookUp(unknown.slice(i, i + 50));
	} catch {
		failed = true;
	}
	for (const term of wanted) if (TITLES.has(term)) titles[term] = TITLES.get(term) ?? null;
	return json({ titles, failed });
}

/** One article's blurb and picture: `?title=` */
export async function GET({ url, locals }) {
	if (!locals.user) error(401, 'Sign in to use Wikipedia');
	const title = modern(url.searchParams.get('title') ?? '');
	if (!title || title.length > 300) error(400, 'A title is needed');
	let card = CARDS.get(title);
	if (!card) {
		try {
			const page = await fetchSource(`${WIKIPEDIA}/api/rest_v1/page/summary/${encodeURIComponent(title.replaceAll(' ', '_'))}`, { timeoutMs: 8000, label: 'Wikipedia' });
			card = { title: page.title, extract: page.extract ?? '', image: page.thumbnail?.source ?? null, url: page.content_urls?.desktop?.page ?? `${WIKIPEDIA}/wiki/${encodeURIComponent(title)}` };
		} catch {
			error(502, 'Wikipedia did not answer');
		}
		keep(CARDS, title, card);
	}
	return json(card);
}
