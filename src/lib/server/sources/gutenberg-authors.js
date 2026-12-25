/**
 * Project Gutenberg's catalogue writes its people as "Family, Given, 1775-1817 [Role]", several separated by semicolons.
 * Pure, so it is tested alone.
 */

import { yearOf } from '../../personaYears.js';
import { ORIGINAL_ROLES } from '../../originalRoles.js';

/** a year, maybe unsure, maybe before the common era */
const YEAR = String.raw`\d{1,4}\??(?: BCE)?`;
/** the last comma-separated part, when it is a date: years lived, years or a century of activity */
const DATE = new RegExp(String.raw`^(?:(?:${YEAR})?-(?:${YEAR})?|(?:active|approximately|jin shi|ju ren)\b.*\d.*|\d+(?:st|nd|rd|th) century.*)$`);
const SPAN = new RegExp(String.raw`^(active (?:approximately )?)?(${YEAR})?(-)?(${YEAR})?$`);

/** "428? BCE" as -428 (null for no year) @param {string | undefined} s */
const number = (s) => (s ? (s.endsWith('BCE') ? -1 : 1) * parseInt(s, 10) : null);

/** one end of a century date: "13th century", "19 century", "4th century B.C." */
const CENTURY = String.raw`(\d{1,2})(?:st|nd|rd|th)? century( B\.C\.| BCE)?`;
const CENTURIES = new RegExp(String.raw`^(active )?(?:approximately )?${CENTURY}(?:-${CENTURY})?$`);

/** the century as a persona's year: the 13th is "12??", the 4th before the common era "-03??" @param {string} n @param {string | undefined} bc */
const centuryYear = (n, bc) => `${bc ? '-' : ''}${String(Number(n) - 1).padStart(2, '0')}??`;

/** a date part as a persona's year range (personaYears.js), or '' where it gives none that can be kept @param {string} date */
function rangeOf(date) {
	const c = CENTURIES.exec(date);
	if (c) {
		const [, active, first, bc, last, lastBc] = c;
		const from = centuryYear(first, bc);
		return `${active ? 'flourished' : 'lived'}:${from}..${last ? centuryYear(last, lastBc) : from}`;
	}
	const m = SPAN.exec(date);
	if (!m) return '';
	const [, active, first, dash, last] = m;
	const from = number(first);
	const to = dash ? number(last) : from;
	// (a persona's years write an unsure digit as "?", so a year the catalogue doubts, "428?", is kept as "042?")
	const year = (/** @type {number | null} */ n, /** @type {string | undefined} */ written) => {
		const y = n === null ? null : yearOf(n);
		if (!y) return '????';
		return written?.includes('?') ? `${y.slice(0, -1)}?` : y;
	};
	return from === null && to === null ? '' : `${active ? 'flourished' : 'lived'}:${year(from, first)}..${year(to, dash ? last : first)}`;
}

/**
 * One person as the catalogue writes them.
 * @param {string} s
 * @returns {{ name: string, date: string, role: string }}
 */
function person(s) {
	let rest = s.replace(/[\u200e\u200f]/g, '').trim();
	const role = /\s*\[([^\]]*)\]$/.exec(rest);
	if (role) rest = rest.slice(0, role.index);
	const parts = rest.split(/,\s*/);
	const date = parts.length > 1 && DATE.test(parts[parts.length - 1]) ? /** @type {string} */ (parts.pop()) : '';
	// "Austen, Jane" is turned about; one name ("Plato") stands as it is, and a longer style ("Bright, Charles, Sir") is left as given
	// (nor is "Augustus, Emperor of Rome" turned about)
	const name = parts.length !== 2 || /^(?:Emperor|Empress|King|Queen|Pope) of /.test(parts[1]) ? parts.join(', ') : /^(?:of|the) /.test(parts[1]) ? parts.join(' ') : `${parts[1]} ${parts[0]}`;
	return { name, date, role: role?.[1] ?? '' };
}

/** @param {string} s */
const people = (s) => s.split(/;\s*/).map(person).filter((p) => p.name);

/** @param {{ name: string, date: string, role: string }} p */
const readable = ({ name, date, role }) => `${name}${date ? ` (${date.replace('-', '–')})` : ''}${role ? ` [${role}]` : ''}`;

/** everyone named, for showing: "Plato (428? BCE–348? BCE); Benjamin Jowett (1817–1893) [Translator]" @param {string} s */
export const readableAuthor = (s) => people(s).map(readable).join('; ');

/** names without dates, so that they match the authority personae, and the dates apart, one entry each @param {{ name: string, date: string }[]} group */
const named = (group) => {
	const years = group.map((p) => rangeOf(p.date));
	return { names: group.map((p) => p.name).join('; '), years: years.some(Boolean) ? years.join(';') : '' };
};

/**
 * What an import's details say of them. Only those with no role are authors. Each original role
 * goes in its own field (originalRoles.js), present only where someone holds the role; `others` lists
 * everyone with any role, for showing.
 * @param {string} s
 * @returns {{ author: string, authorYears: string, others: string } & Record<string, string>}
 */
export function authorDetails(s) {
	const all = people(s);
	const { names: author, years: authorYears } = named(all.filter((p) => !p.role));
	/** @type {Record<string, string>} */
	const credited = {};
	for (const { field, catalogue } of ORIGINAL_ROLES) {
		const { names, years } = named(all.filter((p) => p.role === catalogue));
		if (names) credited[field] = names;
		if (years) credited[`${field}Years`] = years;
	}
	return { author, authorYears, others: all.filter((p) => p.role).map(readable).join('; '), ...credited };
}
