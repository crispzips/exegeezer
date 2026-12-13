import { pinyin } from 'pinyin-pro';
import Sanscript from '@indic-transliteration/sanscript';
import arabicTransliterate from 'arabic-transliterate';
import { transliterate as hebrewTransliterate } from 'hebrew-transliteration';
import { transliterate as greekTransliterate } from 'greek-transliteration';
import anyAscii from 'any-ascii';
import { fetchSource } from '#lib/server/sources/http.js';
import { parseRanges } from '#lib/personaYears.js';

/**
 * English versions of an import's title and authors, kept beside the originals, which stay as they are. For each, in order:
 * the source's own English or Latin form (`provided`); Wikidata's English label (`wikidata`); for a title, a machine
 * translation by Claude (`translation`); for a name or a title still not English, a romanization (`romanization`). A name
 * or title already in Latin letters, in a text in English, needs none (`original`). Failures never stop an import: the
 * step is skipped.
 *
 * The import's details gain `titleEnglish` and `authorEnglish` (several authors separated by `;`, like `author`) with
 * `titleEnglishFrom` and `authorEnglishFrom` (one entry per author).
 */

/** @typedef {'original' | 'provided' | 'wikidata' | 'translation' | 'romanization'} EnglishFrom */
/** @typedef {{ text: string, from: EnglishFrom }} English */

/** the one script a name or title is mostly in, by the first letter that is not Latin */
const SCRIPTS = /** @type {const} */ ([
	['han', /\p{Script=Han}/u],
	['arabic', /\p{Script=Arabic}/u],
	['hebrew', /\p{Script=Hebrew}/u],
	['greek', /\p{Script=Greek}/u],
	['indic', /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Gujarati}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Gurmukhi}]/u]
]);

/**
 * Which script a string is in: 'latin' when it has no letters of any other, else the first other one it has.
 * @param {string} s
 * @returns {'latin' | 'han' | 'arabic' | 'hebrew' | 'greek' | 'indic' | 'other'}
 */
export function scriptOf(s) {
	for (const [name, re] of SCRIPTS) if (re.test(s)) return name;
	return /^[\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]*$/u.test(s) ? 'latin' : 'other';
}

/** the Wikidata language codes of the languages the sources name, and of the scripts */
const LANGUAGE_CODES = { chinese: 'zh', arabic: 'ar', persian: 'fa', hebrew: 'he', greek: 'el', 'ancient greek': 'grc', sanskrit: 'sa', latin: 'la', pali: 'pi', japanese: 'ja', korean: 'ko', turkish: 'tr', russian: 'ru' };
const SCRIPT_CODES = { han: 'zh', arabic: 'ar', hebrew: 'he', greek: 'el', indic: 'sa' };

/**
 * A romanization of text in a non-Latin script: the scholarly one for the script where there is a library (pinyin with
 * tone marks, IJMES, SBL, IAST), a plain letter-for-letter one otherwise. Text already in Latin letters is returned as it is.
 * @param {string} s
 * @returns {string}
 */
export function romanize(s) {
	const text = s.trim();
	let out = text;
	try {
		switch (scriptOf(text)) {
			case 'han':
				out = pinyin(text, { toneType: 'symbol', type: 'array', nonZh: 'consecutive' }).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
				break;
			case 'arabic':
				out = arabicTransliterate(text, 'arabic2latin', 'Arabic');
				break;
			case 'hebrew':
				out = hebrewTransliterate(text);
				break;
			case 'greek':
				out = greekTransliterate(text);
				break;
			case 'indic':
				out = Sanscript.t(text, INDIC_SCHEMES.find(([, re]) => re.test(text))?.[0] ?? 'devanagari', 'iast');
				break;
		}
	} catch {
		out = text;
	}
	// whatever is left in another script (or a library failed) is done letter for letter
	if (scriptOf(out) !== 'latin') out = anyAscii(out);
	return out.replace(/\s+/g, ' ').trim();
}

const INDIC_SCHEMES = /** @type {[string, RegExp][]} */ ([['devanagari', /\p{Script=Devanagari}/u], ['bengali', /\p{Script=Bengali}/u], ['tamil', /\p{Script=Tamil}/u], ['telugu', /\p{Script=Telugu}/u], ['gujarati', /\p{Script=Gujarati}/u], ['kannada', /\p{Script=Kannada}/u], ['malayalam', /\p{Script=Malayalam}/u], ['gurmukhi', /\p{Script=Gurmukhi}/u]]);

const WIKIDATA = 'https://www.wikidata.org/w/api.php';
/** classes of written works Wikidata gives titles to: literary work, written work, book, work */
const WORK_CLASSES = new Set(['Q7725634', 'Q47461344', 'Q571', 'Q386724']);

/** @param {Record<string, string>} params */
export const wikidata = (params) => fetchSource(`${WIKIDATA}?${new URLSearchParams({ format: 'json', ...params })}`, { timeoutMs: 8000, label: 'Wikidata' });

/** @param {any} claim a Wikidata time claim @returns {number | null} */
export function claimYear(claim) {
	const m = /^([+-])0*(\d+)-/.exec(claim?.mainsnak?.datavalue?.value?.time ?? '');
	return m ? (m[1] === '-' ? -1 : 1) * Number(m[2]) : null;
}

/**
 * Whether the years Wikidata gives a person fit those the source gave (a life's start or end within 60 years of the range's).
 * True when the source gave no years, or Wikidata gave no dates.
 * @param {number | null} born @param {number | null} died @param {import('#lib/personaYears.js').YearRange[]} years
 */
export function yearsFitLife(born, died, years) {
	const known = years.filter((r) => /^-?\d{4}$/.test(r.from) || /^-?\d{4}$/.test(r.to));
	if (!known.length) return true;
	if (born === null && died === null) return true;
	return known.some((r) => {
		const from = /^-?\d{4}$/.test(r.from) ? Number(r.from) : null;
		const to = /^-?\d{4}$/.test(r.to) ? Number(r.to) : null;
		return (born !== null && from !== null && Math.abs(born - from) <= 60) || (died !== null && to !== null && Math.abs(died - to) <= 60) || (born !== null && to !== null && Math.abs(born - to) <= 120) || (died !== null && from !== null && Math.abs(died - from) <= 120);
	});
}

function yearsFit(/** @type {any} */ claims, /** @type {import('#lib/personaYears.js').YearRange[]} */ years) {
	return yearsFitLife(claimYear(claims?.P569?.[0]), claimYear(claims?.P570?.[0]), years);
}

/**
 * Wikidata's English label for a name or title written in another language: the entities that have the string as a label or
 * alias, of which the first that is a person (with years that fit) or a written work counts.
 * @param {string} text @param {'person' | 'work'} kind @param {string} lang the Wikidata language code the text is in
 * @param {import('#lib/personaYears.js').YearRange[]} [years]
 * @returns {Promise<string | null>}
 */
export async function wikidataLabel(text, kind, lang, years = []) {
	try {
		const found = await wikidata({ action: 'wbsearchentities', search: text, language: lang, uselang: 'en', type: 'item', limit: '7' });
		const wanted = text.trim().toLowerCase();
		const ids = /** @type {any[]} */ (found?.search ?? []).filter((r) => String(r?.match?.text ?? '').trim().toLowerCase() === wanted).map((r) => String(r.id));
		if (!ids.length) return null;
		const got = await wikidata({ action: 'wbgetentities', ids: ids.join('|'), props: 'claims|labels', languages: 'en' });
		for (const id of ids) {
			const e = got?.entities?.[id];
			const label = e?.labels?.en?.value;
			if (!label) continue;
			const classes = /** @type {any[]} */ (e.claims?.P31 ?? []).map((c) => c?.mainsnak?.datavalue?.value?.id);
			const human = classes.includes('Q5');
			if (kind === 'person' && human && yearsFit(e.claims, years)) return label;
			if (kind === 'work' && !human && (e.claims?.P50 || classes.some((c) => WORK_CLASSES.has(c)))) return label;
		}
	} catch {
		// Wikidata is down or slow: go on to the next way
	}
	return null;
}

/** @type {Promise<string> | undefined} */
let apiKey;
const key = () => (apiKey ??= import('$app/env/private').then((env) => String(/** @type {any} */ (env).ANTHROPIC_API_KEY ?? ''), () => process.env.ANTHROPIC_API_KEY ?? ''));

/** the model that translates titles */
const MODEL = 'claude-haiku-5-5';

/**
 * A machine translation of a title into English, by Claude (only the title, its language and author's name are sent, which
 * are public). Null when there is no ANTHROPIC_API_KEY, or the API fails.
 * @param {string} title @param {string} [language] @param {string} [author]
 * @returns {Promise<string | null>}
 */
export async function translateTitle(title, language = '', author = '') {
	const k = (await key()).trim();
	if (!k) return null;
	try {
		const res = await fetch('https://api.anthropic.com/v1/messages', {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-api-key': k, 'anthropic-version': '2023-06-01' },
			signal: AbortSignal.timeout(20000),
			body: JSON.stringify({
				model: MODEL,
				max_tokens: 120,
				system: 'You translate the titles of books and other written works into English. Reply with the English title alone, no quotation marks and no explanation. Where the work has a well-known English title, give that one; otherwise translate the title literally and plainly. If the title is already English, repeat it.',
				messages: [{ role: 'user', content: JSON.stringify({ title, ...(language ? { language } : {}), ...(author ? { author } : {}) }) }]
			})
		});
		if (!res.ok) return null;
		const out = String((await res.json())?.content?.[0]?.text ?? '').trim().replace(/^["“]|["”]$/g, '');
		return out && out.length <= 300 && !out.includes('\n') ? out : null;
	} catch {
		return null;
	}
}

/** @typedef {{ wikidataLabel: typeof wikidataLabel, translateTitle: typeof translateTitle }} Steps */
/** @type {Steps} */
const STEPS = { wikidataLabel, translateTitle };

const isEnglish = (/** @type {string | undefined} */ language) => !language || /^english$/i.test(language.trim());

/**
 * The English version of a title.
 * @param {string} title @param {{ language?: string, author?: string, provided?: string }} about
 * @param {Steps} [steps] the ways of finding it, replaceable for tests
 * @returns {Promise<English>}
 */
export async function englishTitle(title, { language, author, provided } = {}, steps = STEPS) {
	if (provided?.trim()) return { text: provided.trim(), from: 'provided' };
	const script = scriptOf(title);
	// a Latin-letter title of a text in English is English already
	if (script === 'latin' && isEnglish(language)) return { text: title, from: 'original' };
	const lang = LANGUAGE_CODES[/** @type {keyof typeof LANGUAGE_CODES} */ (String(language ?? '').trim().toLowerCase())] ?? SCRIPT_CODES[/** @type {keyof typeof SCRIPT_CODES} */ (script)];
	if (lang) {
		const label = await steps.wikidataLabel(title, 'work', lang);
		if (label) return { text: label, from: 'wikidata' };
	}
	const translated = await steps.translateTitle(title, language, author);
	if (translated) return { text: translated, from: 'translation' };
	// no more can be done for a title already in Latin letters
	if (script === 'latin') return { text: title, from: 'original' };
	return { text: romanize(title), from: 'romanization' };
}

/**
 * The English version of an author's name: a name in Latin letters is English as it is.
 * @param {string} name @param {{ language?: string, years?: import('#lib/personaYears.js').YearRange[], provided?: string }} about
 * @param {Steps} [steps]
 * @returns {Promise<English>}
 */
export async function englishName(name, { language, years = [], provided } = {}, steps = STEPS) {
	if (provided?.trim()) return { text: provided.trim(), from: 'provided' };
	const script = scriptOf(name);
	if (script === 'latin') return { text: name, from: 'original' };
	const lang = LANGUAGE_CODES[/** @type {keyof typeof LANGUAGE_CODES} */ (String(language ?? '').trim().toLowerCase())] ?? SCRIPT_CODES[/** @type {keyof typeof SCRIPT_CODES} */ (script)];
	if (lang) {
		const label = await steps.wikidataLabel(name, 'person', lang, years);
		if (label) return { text: label, from: 'wikidata' };
	}
	return { text: romanize(name), from: 'romanization' };
}

/**
 * The English fields for an import's details (see the top of this file). `titleEnglish` and `authorEnglish` set by the
 * adapter are the source's own forms, and count as provided.
 * @param {Record<string, string>} details
 * @param {Steps} [steps]
 * @returns {Promise<Record<string, string>>} just the fields to add; none when there is nothing to say
 */
export async function englishFields(details, steps = STEPS) {
	/** @type {Record<string, string>} */
	const out = {};
	const language = details.language;
	const names = String(details.author ?? '').split(';').map((n) => n.trim());
	const providedNames = String(details.authorEnglish ?? '').split(';').map((n) => n.trim());
	const yearsOf = String(details.authorYears ?? '').split(';');
	if (details.title?.trim()) {
		const t = await englishTitle(details.title.trim(), { language, author: names.filter(Boolean).join('; '), provided: details.titleEnglish }, steps);
		out.titleEnglish = t.text;
		out.titleEnglishFrom = t.from;
	}
	if (names.some(Boolean)) {
		const done = await Promise.all(names.map((n, i) => (n ? englishName(n, { language, years: parseRanges(yearsOf[i] ?? ''), provided: providedNames[i] }, steps) : Promise.resolve({ text: '', from: /** @type {EnglishFrom} */ ('original') }))));
		out.authorEnglish = done.map((d) => d.text).join(';');
		out.authorEnglishFrom = done.map((d) => (d.text ? d.from : '')).join(';');
	}
	return out;
}
