/**
 * A back-of-book index made hypertext: what each term of a section typed `index` asks the finder for (see finder.js). The
 * page numbers are not used: a term is found in the paragraphs that have its words.
 *
 * An entry is read from a line ("Kant, Immanuel, 12, 45–47"), from one of several on a line ("law, 3; natural, 45") or
 * from a sub-entry (indented, after a dash or a semicolon, or after "law:"). "law, natural", on one line or as a
 * sub-entry, asks for the phrase "natural law"; a name's sub-entry ("ethics" under "Kant, Immanuel": "Kant" and
 * "ethics"), or one like "and custom", asks for both in one paragraph, in any order.
 */
import { plainText } from './finder.js';

/**
 * @typedef {{ label: string, query: string, lead?: boolean }} Entry `label` is the term as the list shows it, `query` the
 * finder's pattern; a `lead` term is the one its line begins with (not a place in a definition that says the same)
 */
/** @typedef {{ indent: number, phrases: string[], name: boolean, surname?: string }} Head the main entry that sub-entries fall under */

/** words a sub-entry begins or ends with that only join it to its heading ("and law", "influence on") */
const JOINING = /^(?:(?:and|or|as|at|by|for|from|in|of|on|to|with|the|a|an|his|her|their|its|vs\.?|versus)(?:\s+|$))+|(?:\s+(?:and|as|at|by|for|from|in|of|on|to|with|the|vs\.?|versus))+$/gi;

/** a term without the page numbers after it @param {string} s */
export function withoutLocators(s) {
	const cut = s.replace(/(?:,|\t|\.{2,}|…|\s{2,})[\s.…]*(?:\d|[ivxl]+(?=\s*(?:[,–—-]|$))).*$/u, '');
	// (with no comma to part them, numbers at the end are pages; after one, a number before is the term's own)
	return (cut === s ? s.replace(/\s+\d+(?:n\d*|ff?\.?)?(?:\s*[–—-]\s*\d+)?(?:\s+passim)?\.?$/u, '') : cut).replace(/[\s,:;.]+$/u, '');
}

const unique = (/** @type {string[]} */ list) => [...new Set(list.filter(Boolean))];

/** a common noun and its plural (or singular); a name stays as it is @param {string} phrase */
function numbers(phrase) {
	const word = phrase.split(' ').at(-1) ?? '';
	if (!/^\p{Ll}{3,}$/u.test(word)) return [phrase];
	// (a field of study is not the plural of anything: "ethics" is not asked for as "ethic")
	if (/(?:ss|us|is|ethics|physics|politics|matics|nomics|thetics|istics|optics)$/.test(word)) return [phrase];
	if (word.endsWith('ies')) return [phrase, `${phrase.slice(0, -3)}y`];
	if (word.endsWith('s')) return [phrase, phrase.slice(0, -1)];
	if (/[^aeiou]y$/.test(word)) return [phrase, `${phrase.slice(0, -1)}ies`];
	return [phrase, /(?:x|ch|sh)$/.test(word) ? `${phrase}es` : `${phrase}s`];
}

/**
 * A heading and what stands after it, as the text would say them: "natural law", "law of nature", "philosophy of law".
 * Null when they are two things ("law, and custom") and not one phrase.
 * @param {string} head @param {string} rest
 */
function joined(head, rest) {
	if (/^(?:and|or|as|vs\.?|versus|the|a|an|his|her|their|its)\s/i.test(rest)) return null;
	return /^(?:of|in|on|for|to|by|at|from|with)\s/i.test(rest) ? `${head} ${rest}` : `${rest} ${head}`;
}

/** a joined phrase, with the plural of its noun where the noun ends it (not "law of natures") @param {string} phrase @param {string} head */
const forms = (phrase, head) => (phrase.endsWith(head) ? numbers(phrase) : [phrase]);

/** a term without its parentheses and quotation marks @param {string} term */
const bared = (term) => term.replace(/\([^)]*\)?/g, ' ').replace(/["“”()]/g, '').replace(/\s+/g, ' ').trim();

/** whether a term is a person's name turned round ("Kant, Immanuel") @param {string} term */
const isName = (term) => /^\p{Lu}[^,]*,\s*\p{Lu}/u.test(bared(term));

/**
 * The phrases a term may stand for in the text: a name turned round ("Kant, Immanuel" is Immanuel Kant, or Kant), an
 * inverted subject too ("law, natural" is the phrase natural law), a parenthesis left out unless it is an abbreviation.
 * @param {string} term
 */
export function phrasesOf(term) {
	const short = [...term.matchAll(/\((\p{Lu}{2,})\)/gu)].map((m) => m[1]);
	const bare = bared(term);
	const parts = bare.split(',').map((p) => p.trim()).filter(Boolean);
	if (parts.length < 2) return unique([...numbers(parts[0] ?? ''), ...short]);
	const [last, first] = parts;
	if (isName(bare)) return unique([`${first} ${last}`, last, ...short]);
	const phrase = joined(last, first);
	return unique([...(phrase ? forms(phrase, last) : numbers(bare.replaceAll(',', ''))), ...short]);
}

/** @param {string[]} phrases @returns {string} any of them, as the finder is asked */
const anyOf = (phrases) => phrases.map((p) => `"${p}"`).join(' OR ');

/** @param {string[]} phrases @returns {string} any of them, to be joined to something else */
const group = (phrases) => (phrases.length > 1 ? `(${anyOf(phrases)})` : anyOf(phrases));

/**
 * The pieces of a line: entries run together on it ("Plato, 4 Plotinus, 9"), and those after a semicolon or a colon,
 * which are sub-entries unless they begin with a capital.
 * @param {string} line
 * @returns {{ text: string, sub: boolean }[]}
 */
function pieces(line) {
	const runOn = line.split(/(?<=,\s?\d[\dn–—-]{0,12})\s+(?!(?:passim|ff?\b|see\b))(?=\p{L})/iu);
	return runOn.flatMap((run) =>
		run.split(/;|:(?=\s*[^\d\s])/).map((text, i) => ({ text, sub: i > 0 && !/^\s*(?!see\b)\p{Lu}/iu.test(text.replace(/^\s*\p{Ll}/u, '_')) }))
	);
}

/**
 * The entries of an index, paragraph by paragraph (a sub-entry may be in a later paragraph than its heading).
 * @param {string[]} texts the index's paragraphs, in order
 * @returns {Entry[][]}
 */
export function parseIndex(texts) {
	/** @type {Head | null} */
	let head = null;
	// (where some entries begin small, those that begin with a capital are names, whose sub-entries are not phrases of theirs)
	const smallEntries = texts.some((text) => text.split('\n').some((line) => /^\p{Ll}/u.test(plainText(line))));
	return texts.map((text) => {
		/** @type {Entry[]} */
		const entries = [];
		for (const raw of text.split('\n')) {
			const indent = /^[ \t\u00a0\u2003]*/.exec(raw)?.[0].length ?? 0;
			const line = plainText(raw.trim()).replace(/\\$/, '').trim();
			// (a letter of the alphabet standing over its entries)
			if (/^\p{L}$/u.test(line)) {
				head = null;
				continue;
			}
			for (const piece of pieces(line)) {
				let rest = piece.text.trim();
				const dashed = /^[—–-]+\s*/.exec(rest);
				if (dashed) rest = rest.slice(dashed[0].length);
				// "see" and "see also" send the reader to other terms
				const seen = /(?:^|[.,;(]\s*|\s+)see(?:\s+(?:also|under))?\s+(.+?)\)?\.?$/i.exec(rest);
				if (seen) rest = rest.slice(0, seen.index);
				const label = withoutLocators(rest.trim());
				const targets = seen ? seen[1].split(/\s*;\s*/).map(withoutLocators) : [];
				if (/\p{L}|\p{N}{4}/u.test(label)) {
					const sub = !!head && (piece.sub || !!dashed || indent > head.indent);
					const phrases = phrasesOf(sub ? label.replace(JOINING, '') : label);
					const phrase = sub && head && !head.name ? joined(head.phrases[0], bared(label)) : null;
					// (a term with no locators of its own stands for what it points to)
					const own = label.length === rest.trim().replace(/[\s,:;.]+$/, '').length;
					if (sub && head) {
						// (under a name, its surname and the sub-entry's words, anywhere in one paragraph)
						const over = head.surname ? [head.surname] : head.phrases;
						const both = phrases.length ? `${group(over)} ${group(phrases)}` : anyOf(over);
						entries.push({ label, query: phrase ? anyOf(forms(phrase, head.phrases[0])) : both });
					} else if (phrases.length) {
						const surname = isName(label) ? bared(label).split(',')[0].trim() : undefined;
						head = { indent, phrases, surname, name: !!surname || (smallEntries && /^\p{Lu}/u.test(label)) };
						entries.push({ label, query: anyOf(unique([...phrases, ...(own ? targets.flatMap(phrasesOf) : [])])) });
					}
				}
				for (const target of targets) {
					const phrases = phrasesOf(target);
					if (phrases.length) entries.push({ label: target, query: anyOf(phrases) });
				}
			}
		}
		return entries;
	});
}

/** an abbreviation that stands alone before what it stands for: "NATO", "PhD", "U.S.", "cf." */
const ABBREVIATION = /^(?:\p{Lu}[\p{Lu}\p{N}&./-]+s?|\p{Ll}*\p{Lu}\p{Ll}*\p{Lu}\p{L}*|(?:\p{L}\.){2,}|\p{L}{1,5}\.)$/u;

/**
 * What an abbreviation asks for. One with capitals is matched as written, so that "WHO" does not find every "who".
 * @param {string} abbreviation
 */
function abbreviationQuery(abbreviation) {
	if (!/\p{Lu}/u.test(abbreviation)) return anyOf([abbreviation]);
	const pattern = abbreviation.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
	const plural = /\p{Lu}$/u.test(abbreviation) ? 's?' : '';
	const end = /[\p{L}\p{N}]$/u.test(abbreviation) ? '(?![\\p{L}\\p{N}])' : '';
	return `/(?<![\\p{L}\\p{N}])${pattern}${plural}${end}/`;
}

/**
 * The term a line of a glossary or a list of abbreviations is about, or '' if it is not an entry's first line: what stands
 * in bold or italic at its head, in a table's first column, or before a tab, colon, dash or full stop; or a short line on
 * its own, its definition after it.
 * @param {string} line as written @param {boolean} abbreviations whether "NATO North Atlantic…" is an entry
 */
function leadTerm(line, abbreviations) {
	let rest = line.trim().replace(/^(?:[-+*]|\d+\.|>)\s+/, '');
	if (!rest || /^(?:[:#[]|\|?\s*:?-{3,})/.test(rest)) return '';
	if (rest.startsWith('|')) rest = rest.split('|')[1]?.trim() ?? '';
	const marked = /^(\*\*|__|\*|_)(.+?)\1/.exec(rest);
	let term = marked ? marked[2] : '';
	if (!term) {
		const parted = /\t|\s{2,}|:(?=\s|$)|\s+[–—=-]\s+|—|(?<=\p{Ll}{2}|\))\.\s+(?=\p{Lu})/u.exec(rest);
		const first = rest.split(/\s/)[0];
		if (abbreviations && ABBREVIATION.test(first) && (!parted || parted.index > first.length)) term = first;
		else if (parted) term = rest.slice(0, parted.index);
		else if (abbreviations && /\(\p{Lu}[\p{L}\p{N}&.]+\)$/u.test(rest)) term = rest;
		else if (!/[.!?]$/.test(rest) && rest.split(/\s+/).length <= (abbreviations ? 1 : 5)) term = rest;
	}
	term = plainText(term).replace(/[\s:,;–—-]+$/u, '');
	// (longer than this is a sentence of prose, not a term; a letter alone is the alphabet's heading)
	return term.length > 1 && term.length <= 80 && term.split(/\s+/).length <= 8 ? term : '';
}

/**
 * What an abbreviation stands for, from what follows it on its line, in the next column of its table, or on the line
 * after it. More than one meaning is set apart by semicolons; a remark in parentheses is not part of it.
 * @param {string} line as written @param {string} label the abbreviation @param {string} next the line after
 * @returns {string[]}
 */
function unabridged(line, label, next) {
	const cells = line.trim().startsWith('|') ? line.split('|').slice(2) : null;
	const own = plainText(line.trim()).trim();
	let rest = cells ? plainText(cells[0] ?? '') : own.slice(own.indexOf(label) + label.length);
	rest = rest.replace(/^[\s:;,.=—–-]+/u, '');
	// (nothing after it: the line below says, unless that is another entry)
	if (!rest && !cells && (/^\s*:/.test(next) || /^\S+\s+\S/.test(next.trim()) && !leadTerm(next, true))) rest = plainText(next.trim()).replace(/^[\s:]+/, '');
	return rest
		.replace(/\([^)]*\)/g, ' ')
		.split(';')
		.map((meaning) => meaning.replace(/["“”()]/g, '').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,.:]+$/g, ''))
		.filter((meaning) => meaning.length > 1 && meaning.split(' ').length <= 12);
}

/** whether the capitals of a phrase spell an abbreviation: how a glossary's meaning is told from its definition */
const spells = (/** @type {string} */ phrase, /** @type {string} */ abbreviation) =>
	(phrase.match(/(?<![\p{L}\p{N}])\p{Lu}/gu) ?? []).join('') === abbreviation.replace(/[^\p{Lu}]/gu, '');

/** an abbreviation, or what it stands for @param {string} abbreviation @param {string[]} meanings */
const eitherForm = (abbreviation, meanings) => [abbreviationQuery(abbreviation), ...(meanings.length ? [anyOf(meanings)] : [])].join(' OR ');

/**
 * The terms of a glossary, or the abbreviations of a list of them, paragraph by paragraph.
 * @param {string[]} texts
 * @param {boolean} abbreviations
 * @returns {Entry[][]}
 */
export function parseTerms(texts, abbreviations) {
	const paragraphs = texts.map((text) => text.split('\n').filter((line) => line.trim()));
	return paragraphs.map((lines, at) =>
		lines.flatMap((line, i) => {
			const next = lines[i + 1] ?? paragraphs[at + 1]?.[0] ?? '';
			// (the row over a table's rule names its columns)
			if (/^\s*\|?\s*:?-{3,}/.test(next) && line.includes('|')) return [];
			const term = leadTerm(line, abbreviations);
			if (!term) return [];
			// "North Atlantic Treaty Organization (NATO)" is both forms at once
			const both = /^(.+?)\s*\((\p{Lu}[\p{L}\p{N}&.]*\p{Lu}\.?)\)$/u.exec(term);
			if (both) {
				const [, meaning, short] = both;
				// (in a list of abbreviations it is listed for the abbreviation, which does not begin its line)
				const query = eitherForm(short, [meaning.replace(/["“”]/g, '')]);
				return [abbreviations ? { label: short, query, lead: false } : { label: term, query, lead: true }];
			}
			const short = /^\p{Lu}[\p{Lu}\p{N}&./-]+$/u.test(term);
			if (abbreviations || short) {
				const meanings = unabridged(line, term, next).filter((m) => abbreviations || spells(m, term));
				return [{ label: term, query: eitherForm(term, meanings), lead: true }];
			}
			const phrases = phrasesOf(term);
			return phrases.length ? [{ label: term, query: anyOf(phrases), lead: true }] : [];
		})
	);
}

/** the section types whose paragraphs list terms to be found in the text */
const LISTS = new Set(['index', 'glossary', 'list-of-abbreviations']);

/**
 * The paragraphs of a front or back matter section that list terms: all of them if the section is typed as an index, a
 * glossary or a list of abbreviations, otherwise those under a sub-header that is.
 * @param {{ sectionType?: string, paragraphs: { id: string, level?: number, sectionType?: string }[] }} section
 * @returns {Map<string, string>} each one's id and which kind of list it is in
 */
export function listParagraphs(section) {
	const ids = new Map();
	/** level of the listing sub-section being read, or 0, and its type */
	let inside = 0;
	let kind = '';
	for (const p of section.paragraphs) {
		const level = p.level ?? 0;
		if (level > 0) {
			if (inside && level <= inside) inside = 0;
			if (!inside && LISTS.has(p.sectionType ?? '')) [inside, kind] = [level, /** @type {string} */ (p.sectionType)];
		} else {
			const type = inside ? kind : (section.sectionType ?? '');
			if (LISTS.has(type)) ids.set(p.id, type);
		}
	}
	return ids;
}
