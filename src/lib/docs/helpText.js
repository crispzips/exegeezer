import { SECTION_BY_ID, TREE } from './sections.js';

/** the Help tab's title */
export const HELP_TITLE = 'Help';

/** the id of the header that opens a section in the Help text @param {string} sectionId */
export const headerId = (sectionId) => `help-${sectionId}`;

/**
 * The documentation as a text like any other: a stringed text, structured by sections. Each section is a header, as deep as the
 * section is (Interfaces, then what is in it, and so on), followed by its paragraphs.
 * @returns {{ id: string, originalIndex: number, text: string, level: number }[]}
 */
export function helpItems() {
	/** @type {{ id: string, text: string, level: number }[]} */
	const items = [];
	for (const s of TREE) {
		items.push({ id: headerId(s.id), text: `${'#'.repeat(s.depth + 1)} ${s.title}`, level: s.depth + 1 });
		s.body.split(/\n{2,}/).forEach((text, i) => items.push({ id: `${headerId(s.id)}-${i}`, text, level: 0 }));
	}
	return items.map((p, originalIndex) => ({ ...p, originalIndex }));
}

/** the headers from the outermost section down to a section, as the views' `goToSection` wants them @param {string} sectionId */
export function headerPath(sectionId) {
	/** @type {string[]} */
	const path = [];
	for (let s = SECTION_BY_ID.get(sectionId); s; s = s.parent ? SECTION_BY_ID.get(s.parent) : undefined) path.unshift(headerId(s.id));
	return path;
}
