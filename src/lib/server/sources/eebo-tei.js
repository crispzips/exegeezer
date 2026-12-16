/**
 * An EEBO-TCP book's TEI file as Markdown, and what its header says. Spelling is left as transcribed (long s included).
 * It touches no network and no database.
 */
import { xmlToHtml } from './xml.js';
import { htmlToMarkdown, decodeEntities } from './html.js';

/** elements that stand as paragraphs of their own */
const PARAGRAPHS = new Set(['p', 'l', 'head', 'item', 'label', 'row', 'speaker', 'stage', 'trailer', 'salute', 'signed', 'byline', 'dateline', 'ab', 'closer', 'opener', 'argument', 'epigraph']);
/** elements that only group others: a break before and after, unless they sit inside a line or paragraph */
const GROUPS = new Set(['lg', 'list', 'table', 'q', 'bibl', 'sp', 'floatingText', 'postscript', 'figure']);
/** a division with no heading of its own is named after its type, except these, which say nothing */
const UNNAMED = new Set(['text', 'part', 'section', 'subsection', 'illustration', 'transition_section']);
/** the longest a heading may be (LIMITS.section, less its "#"s); a longer one is kept as a paragraph */
const MAX_HEADING = 1900;

/** @param {string} s */
const escapeXml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * The marks of the transcription made into words: words broken at a line's end are joined, an abbreviation mark the printer
 * used is given as the letters it stands for, and what could not be read keeps the transcribers' own sign (• a letter).
 * @param {string} xml
 */
function tidy(xml) {
	return (
		xml
			// (the file's own indentation before or after the mark is not a space in the word)
			.replace(/(?:(?<=>)[ \t]*\n\s*)?<g ref="char:EOL(?:un)?hyphen"\s*\/>(?:[ \t]*\n\s*)?/g, '')
			.replace(/<expan>([\s\S]*?)<\/expan>/g, (_, inner) => {
				const expanded = [...inner.matchAll(/<ex>([\s\S]*?)<\/ex>/g)].map((m) => m[1].trim()).join('');
				return expanded || inner.trim();
			})
			.replace(/<gap\b([^>]*?)(?:\/>|>([\s\S]*?)<\/gap>)/g, (_, attrs, inner) => {
				if (/reason="duplicate"/.test(attrs)) return '';
				return /<desc>([\s\S]*?)<\/desc>/.exec(inner ?? '')?.[1] ?? '〈…〉';
			})
			.replace(/<lb\b[^>]*\/>/g, ' ')
	);
}

/**
 * Give each division a heading: its own first `head`, or else its kind ("Title page", "Poem 2"). Deeper divisions get deeper headings.
 * @param {string} xml
 */
function withHeadings(xml) {
	/** @type {boolean[]} */
	const stack = [];
	let out = '';
	let at = 0;
	const division = /<div\b([^>]*?)(\/?)>|<\/div>/g;
	/** @type {RegExpExecArray | null} */
	let m;
	while ((m = division.exec(xml))) {
		if (m[0] === '</div>') {
			stack.pop();
			continue;
		}
		const [tag, attrs, selfClosing] = m;
		if (selfClosing) continue;
		const rest = xml.slice(division.lastIndex, division.lastIndex + 2000);
		const own = /^((?:\s|<(?:pb|milestone)\b[^>]*\/>)*)<head\b[^>]*>([\s\S]*?)<\/head>/.exec(rest);
		const type = /\stype="([^"]*)"/.exec(attrs)?.[1] ?? '';
		const n = /\sn="([^"]*)"/.exec(attrs)?.[1] ?? '';
		const level = Math.min(6, stack.filter(Boolean).length + 1);
		let heading = '';
		let skip = 0;
		if (own && own[2].replace(/<[^>]+>/g, '').trim().length <= MAX_HEADING) {
			heading = `${own[1]}<ex-h l="${level}">${own[2]}</ex-h>`;
			skip = own[0].length;
		} else if (!own && type && (n || !UNNAMED.has(type))) {
			const words = type.replace(/_/g, ' ');
			heading = `<ex-h l="${level}">${escapeXml(`${words.charAt(0).toUpperCase()}${words.slice(1)} ${n}`.trim())}</ex-h>`;
		}
		stack.push(!!heading);
		out += xml.slice(at, m.index) + tag + heading;
		at = division.lastIndex + skip;
		division.lastIndex = at;
	}
	return out + xml.slice(at);
}

/** @param {string} xml */
function convert(xml) {
	const html = xmlToHtml(xml, (name, attrs, ancestors) => {
		if (name === 'ex-h') return `h${attrs.l}`;
		if (name === 'figDesc' || name === 'teiHeader') return null;
		if (name === 'hi') return /^su[pb]$/.test(attrs.rend ?? '') ? '' : 'i';
		if (name === 'cell') return 'td';
		if (PARAGRAPHS.has(name)) return 'p';
		if (GROUPS.has(name)) return ancestors.some((a) => a === 'p' || a === 'l' || a === 'head') ? '' : 'div';
		return '';
	});
	// A numbered line stays as printed: the escape goes after the number ("1\. Knowledge"), where Markdown reads it as one.
	// (A no-break space in its place would not do: splitParagraphs would still take the line for a list's, and join them.)
	return htmlToMarkdown(html, { baseLevel: 1 })
		.replace(/^\\(\d+)([.)])/gm, '$1\\$2')
		.normalize('NFC');
}

/**
 * The words of a book, without its header: divisions as headings, each paragraph and each line of verse a paragraph, page breaks
 * gone, and the notes (mostly printed in the margin) gathered at the end, marked [1], [2]… where they stood.
 * @param {string} xml a whole TEI file
 * @returns {{ body: string, notes: number, unread: boolean }} `unread`: some letters or words could not be transcribed
 */
export function toMarkdown(xml) {
	const start = xml.search(/<text[\s>]/);
	const end = xml.lastIndexOf('</text>');
	if (start < 0 || end < start) return { body: '', notes: 0, unread: false };
	let text = tidy(xml.slice(start, end + '</text>'.length));
	const unread = /<gap\b[^>]*reason="illegible"/.test(xml);

	/** @type {string[]} */
	const notes = [];
	// innermost first, so that a note within a note is its own
	const note = /<note\b[^>]*(?<!\/)>((?:(?!<note\b)[\s\S])*?)<\/note>/g;
	for (let before = ''; before !== text; ) {
		before = text;
		text = text.replace(note, (_, inner) => {
			const words = convert(inner).replace(/\s*\n+\s*/g, ' ').trim();
			if (!words) return '';
			notes.push(words);
			return ` [${notes.length}]`;
		});
	}

	let body = convert(withHeadings(text));
	if (body && notes.length) body += `\n\n# Notes\n\n${notes.map((n, i) => `[${i + 1}] ${n}`).join('\n\n')}`;
	return { body, notes: notes.length, unread };
}

/** @param {string} xml @param {string} tag the words of the first such element @returns {string} */
const first = (xml, tag) => decodeEntities((new RegExp(`<${tag}\\b[^>]*(?<!/)>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1] ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/**
 * What a book's header says: whether it gives up the transcription to the public domain (CC0), who printed it, where and
 * when, and the languages it is in.
 * @param {string} xml a whole TEI file (only its header is read)
 * @returns {{ cc0: boolean, title: string, printed: string, date: string, languages: string[] }}
 */
export function readHeader(xml) {
	const header = xml.slice(0, xml.indexOf('</teiHeader>') + 1 || 60_000);
	const availability = /<availability\b[\s\S]*?<\/availability>/.exec(header)?.[0] ?? '';
	const original = /<biblFull\b[\s\S]*?<\/biblFull>/.exec(header)?.[0] ?? '';
	const imprint = /<publicationStmt\b[\s\S]*?<\/publicationStmt>/.exec(original)?.[0] ?? '';
	return {
		cc0: /creativecommons\.org\/publicdomain\/zero\//.test(availability),
		title: first(header, 'title'),
		printed: [first(imprint, 'pubPlace'), first(imprint, 'publisher'), first(imprint, 'date')].filter(Boolean).join(' '),
		date: first(imprint, 'date'),
		languages: [...header.matchAll(/<language\b[^>]*\bident="([a-z]{2,3})"/g)].map((m) => m[1])
	};
}
