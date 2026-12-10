/** Colour coding for raw view: the source split into [text, kind] pieces, which the viewer turns into coloured spans. */

/** @typedef {'key' | 'string' | 'number' | 'literal' | 'punct' | 'mark' | 'header' | 'bold' | 'italic' | 'code' | 'link' | 'plain'} TokenKind */
/** @typedef {[string, TokenKind]} Token */

const JSON_TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],:]/g;

/** JSON: keys, strings, numbers, true/false/null, and punctuation.
 * @param {string} source
 * @returns {Token[]} */
export function jsonTokens(source) {
	/** @type {Token[]} */
	const out = [];
	let last = 0;
	for (const m of source.matchAll(JSON_TOKEN)) {
		if (m.index > last) out.push([source.slice(last, m.index), 'plain']);
		if (m[1] !== undefined) {
			out.push([m[1], m[2] ? 'key' : 'string']);
			if (m[2]) out.push([m[2], 'punct']);
		} else if (/^[{}[\],:]$/.test(m[0])) out.push([m[0], 'punct']);
		else out.push([m[0], /^-?\d/.test(m[0]) ? 'number' : 'literal']);
		last = m.index + m[0].length;
	}
	if (last < source.length) out.push([source.slice(last), 'plain']);
	return out;
}

const INLINE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\*[^*\s][^*\n]*\*|_[^_\s][^_\n]*_|\[[^\]\n]*\]\([^)\n]*\))/g;
const LINE_MARK = /^(\s*(?:>\s*)*(?:[-*+]\s+|\d+[.)]\s+)?)/;

/** Markdown: header lines (the # marks apart from the title), list and quote marks, bold, italic, code and links.
 * @param {string} source
 * @returns {Token[]} */
export function markdownTokens(source) {
	/** @type {Token[]} */
	const out = [];
	source.split('\n').forEach((line, i, lines) => {
		const header = /^(\s*#{1,6})(\s.*)?$/.exec(line);
		if (header) {
			out.push([header[1], 'mark']);
			if (header[2]) out.push([header[2], 'header']);
		} else {
			const [mark] = /** @type {RegExpExecArray} */ (LINE_MARK.exec(line));
			if (mark.trim()) out.push([mark, 'mark']);
			else if (mark) out.push([mark, 'plain']);
			const rest = line.slice(mark.length);
			let last = 0;
			for (const m of rest.matchAll(INLINE)) {
				if (m.index > last) out.push([rest.slice(last, m.index), 'plain']);
				const t = m[0];
				out.push([t, t[0] === '`' ? 'code' : t[0] === '[' ? 'link' : t[0] === '*' && t[1] !== '*' ? 'italic' : t[0] === '_' && t[1] !== '_' ? 'italic' : 'bold']);
				last = m.index + t.length;
			}
			if (last < rest.length) out.push([rest.slice(last), 'plain']);
		}
		if (i < lines.length - 1) out.push(['\n', 'plain']);
	});
	return out;
}

/** each kind's colour (whole class names, so Tailwind finds them)
 * @type {Record<TokenKind, string>} */
export const RAW_COLOURS = {
	key: 'text-blue',
	string: 'text-green',
	number: 'text-orange',
	literal: 'text-magenta',
	punct: 'text-grey2',
	mark: 'text-magenta',
	header: 'text-violet font-bold',
	bold: 'text-orange font-bold',
	italic: 'text-cyan italic',
	code: 'text-green',
	link: 'text-blue',
	plain: ''
};
/** the text's type, in the view and in its minimap */
export const RAW_FONT = 'font-mono text-sm leading-relaxed break-words whitespace-pre-wrap';
