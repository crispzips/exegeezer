import { xmlToHtml } from './xml.js';
import { htmlToMarkdown, decodeEntities } from './html.js';

/**
 * A play from DraCor (TEI) as Markdown: acts and scenes as headings, the cast list as a section of its own, and each speech one
 * paragraph, the speaker first in bold, then what is said (each line of verse on a line of its own, within the paragraph), with stage directions in
 * italics, inline in the speech or as paragraphs of their own between speeches.
 */

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
const DIVISIONS = /** @type {Record<string, string>} */ ({ act: 'Act', scene: 'Scene', prologue: 'Prologue', epilogue: 'Epilogue' });

/**
 * Plays differ in how much of their structure is named: a division with no heading (or an empty `<head/>`) is given one, "Act II"
 * or "Scene 3" from its number, so the sections of the text stay findable. Scenes are counted within their act.
 * @param {string} xml the text part of a file
 */
export function nameDivisions(xml) {
	xml = xml.replace(/<head\b[^>]*\/>|<head\b[^>]*>\s*<\/head>/g, '');
	let act = 0;
	let scene = 0;
	return xml.replace(/<div\b([^>]*)>(\s*<head\b)?/g, (m, attrs, head) => {
		if (head) return m;
		const type = /\btype="([^"]*)"/.exec(attrs)?.[1]?.toLowerCase() ?? '';
		const n = /\bn="([^"]*)"/.exec(attrs)?.[1] ?? '';
		if (type === 'act') {
			act = Number(n) || act + 1;
			scene = 0;
			return `${m.replace(/\s*$/, '')}<head>Act ${ROMAN[act] ?? act}</head>`;
		}
		if (type === 'scene') {
			scene = Number(n) || scene + 1;
			return `${m.replace(/\s*$/, '')}<head>Scene ${scene}</head>`;
		}
		if (DIVISIONS[type]) return `${m.replace(/\s*$/, '')}<head>${DIVISIONS[type]}</head>`;
		return m;
	});
}

/**
 * @param {string} xml the whole file
 * @returns {{ body: string, stage: boolean }} `stage`: there are stage directions
 */
export function convertPlay(xml) {
	const start = xml.search(/<text[\s>]/);
	if (start < 0) return { body: '', stage: false };
	let src = nameDivisions(xml.slice(start));
	const stage = /<stage\b/.test(src);
	// the cast list is a division of its own, headed by its own title or else "Characters"
	src = src.replace(/<castList\b([^>]*)>(\s*<head\b)?/g, (m, _a, head) => (head ? m : `${m.replace(/\s*$/, '')}<head>Characters</head>`));
	// a speaker or a direction is bold or italic only as far as its words go; a role is parted from its description by a comma
	src = src
		.replace(/(<(speaker|stage)\b[^>]*>)\s+/g, '$1')
		.replace(/\s+(<\/(?:speaker|stage)>)/g, '$1')
		.replace(/([^,.;:\s])(\s*<\/role>)(\s*<roleDesc\b)/g, '$1,$2$3')
		.replace(/<\/(speaker|role|roleDesc|stage)>/g, '</$1> ')
		// a line break parts two words, unless the file says it falls within one
		.replace(/<lb\b([^>]*)\/>/g, (_, a) => (/\bbreak="no"/.test(a) ? '' : ' '));
	let html = xmlToHtml(src, (name, attrs, ancestors) => {
		switch (name) {
			// what is not the play's words
			case 'teiHeader':
			case 'note':
			case 'sic':
			case 'abbr':
			case 'del':
			case 'gap':
			case 'titlePage':
			case 'fw':
			case 'pb':
			case 'lb':
			case 'milestone':
			case 'figure':
				return null;
			case 'head': {
				if (ancestors.includes('castGroup')) return 'p';
				const depth = ancestors.filter((a) => a === 'div' || a === 'castList').length;
				return `h${Math.min(6, Math.max(1, depth))}`;
			}
			case 'sp':
			case 'castItem':
			case 'trailer':
			case 'epigraph':
			case 'item':
				return 'p';
			case 'stage':
				// between speeches it is a paragraph; inside a speech it runs on in italics
				return ancestors.includes('sp') || ancestors.includes('p') ? 'em' : 'p';
			case 'speaker':
				return 'strong';
			case 'emph':
			case 'hi':
				return 'em';
			case 'l':
				return 'span';
			case 'p':
				// a speech's own paragraphs run on within it
				return ancestors.includes('sp') || ancestors.includes('castItem') ? 'u' : 'p';
			default:
				return '';
		}
	});
	// the speaker, then what is said; each line of verse is marked (\u0005) to be broken, the paragraphs of a speech run on
	html = html.replace(/<\/span>\s*<span>/g, '\u0005').replace(/<\/?(?:span|u)>/g, ' ');
	const blocks = htmlToMarkdown(html, { baseLevel: 1 })
		.split(/\n{2,}/)
		.map((b) => decodeEntities(b).replace(/[ \t]*\n[ \t]*/g, ' ').replace(/ {2,}/g, ' ').trim())
		// (a backslash at a line's end is Markdown's line break, which keeps the lines one paragraph: see splitParagraphs)
		.map((b) => b.replace(/ *\u0005 */g, '\\\n'))
		.filter(Boolean);
	return { body: blocks.join('\n\n'), stage };
}
