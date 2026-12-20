import katex from 'katex';

/**
 * Mathematics for markdown-it, typeset by KaTeX. TeX goes between dollar signs ("$x^2$" inline, "$$ ... $$" as its own
 * displayed line), or between "\( ... \)" and "\[ ... \]". A single dollar opens a formula only when a non-space follows
 * it, and closes it only when a non-space precedes it and no digit follows ("it cost $5 and $6" stays text). "\$" is a
 * plain dollar sign. MathML ("<math> ... </math>") is let through after cleaning (see sanitizeMathML) and drawn by the browser. TeX that KaTeX cannot read is shown as written, in red, never as an error.
 * @param {string} tex
 * @param {boolean} display
 */
export function typeset(tex, display) {
	return katex.renderToString(tex, { displayMode: display, throwOnError: false, output: 'htmlAndMathml', strict: 'ignore', trust: false });
}

/** The MathML elements let through; anything else (scripts, links, images, foreign content) makes the whole formula plain text. */
const MATHML_ELEMENTS = new Set(
	'math mi mn mo ms mtext mspace mrow mfrac msqrt mroot mstyle merror mpadded mphantom mfenced menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mtd mlabeledtr semantics'.split(' ')
);
/** Elements dropped with everything inside them (a formula's alternative encodings, which are not shown) */
const MATHML_DROPPED = new Set(['annotation', 'annotation-xml']);
/** The attributes let through: presentation only, no events, links or styles. */
const MATHML_ATTRIBUTES = new Set(
	'display displaystyle scriptlevel mathvariant mathsize mathcolor mathbackground stretchy fence separator separators lspace rspace largeop movablelimits accent accentunder linethickness columnalign rowalign columnspan rowspan columnspacing rowspacing columnlines rowlines frame equalrows equalcolumns open close notation width height depth voffset form symmetric minsize maxsize align'.split(' ')
);
/** A value of these characters only: no quotes, angle brackets, or anything that could be a script or style */
const SAFE_VALUE = /^[\w\s.,%#+\-:;()]*$/;

/**
 * MathML read from the text, made safe: only the elements and attributes above are kept, written out afresh, so
 * nothing in the source reaches the page unchecked. Returns null when it is not well formed or holds anything else.
 * @param {string} source one "<math ...> ... </math>"
 * @returns {string | null}
 */
export function sanitizeMathML(source) {
	const out = [];
	/** @type {string[]} */
	const stack = [];
	let dropping = 0;
	let last = 0;
	const text = (/** @type {string} */ t) => {
		if (dropping || !t) return;
		if (!stack.length && t.trim()) return void (out.length = 0);
		out.push(t.replace(/&(?![#\w]+;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
	};
	for (const m of source.matchAll(/<!--[\s\S]*?-->|<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g)) {
		text(source.slice(last, m.index));
		last = m.index + m[0].length;
		if (m[0].startsWith('<!--')) continue;
		const [, closing, rawName, rawAttrs, selfClosing] = m;
		const name = rawName.toLowerCase();
		if (MATHML_DROPPED.has(name)) {
			if (selfClosing) continue;
			if (closing) dropping--;
			else dropping++;
			if (dropping < 0) return null;
			continue;
		}
		if (dropping) continue;
		if (!MATHML_ELEMENTS.has(name)) return null;
		if (closing) {
			if (stack.pop() !== name) return null;
			out.push(`</${name}>`);
			continue;
		}
		let attrs = '';
		for (const a of rawAttrs.matchAll(/([\w:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
			const key = a[1].toLowerCase();
			if (key === 'xmlns' || key.startsWith('xmlns:')) continue;
			if (!MATHML_ATTRIBUTES.has(key)) continue;
			const value = a[2] ?? a[3] ?? '';
			if (!SAFE_VALUE.test(value)) return null;
			attrs += ` ${key}="${value}"`;
		}
		if (selfClosing) out.push(`<${name}${attrs}></${name}>`);
		else {
			stack.push(name);
			out.push(`<${name}${attrs}>`);
		}
	}
	text(source.slice(last));
	if (stack.length || dropping || !out.length || !out[0].startsWith('<math')) return null;
	return out.join('');
}

/** @type {Record<string, string>} */
const CLOSE = { '$': '$', '$$': '$$', '\\(': '\\)', '\\[': '\\]' };

/** @param {string} src @param {number} from @param {string} close @returns {number} index of the closing mark, or -1 */
function findClose(src, from, close) {
	for (let i = from; i < src.length; i++) {
		if (src[i] === '\\' && !src.startsWith(close, i)) {
			i++;
			continue;
		}
		if (!src.startsWith(close, i)) continue;
		if (close === '$') {
			if (/\s/.test(src[i - 1] ?? '') || /\d/.test(src[i + 1] ?? '')) continue;
			if (src[i + 1] === '$') continue;
		}
		return i;
	}
	return -1;
}

/** @param {any} state @param {boolean} silent */
function inlineMath(state, silent) {
	const src = state.src;
	const pos = state.pos;
	const open = src.startsWith('$$', pos) ? '$$' : src.startsWith('\\(', pos) ? '\\(' : src.startsWith('\\[', pos) ? '\\[' : src[pos] === '$' ? '$' : '';
	if (!open) return false;
	const start = pos + open.length;
	if (open === '$' && (/\s/.test(src[start] ?? ' ') || src[start] === '$')) return false;
	const end = findClose(src, start, CLOSE[open]);
	if (end < 0 || end === start) return false;
	const tex = src.slice(start, end);
	if (open === '$' && tex.includes('\n\n')) return false;
	if (!silent) {
		const token = state.push('math_inline', 'math', 0);
		token.content = tex;
		token.markup = open;
		token.meta = { display: open === '$$' || open === '\\[' };
	}
	state.pos = end + CLOSE[open].length;
	return true;
}

/** a MathML formula in the text: "<math> ... </math>", cleaned by sanitizeMathML (else it stays plain text) */
/** @param {any} state @param {boolean} silent */
function inlineMathML(state, silent) {
	const src = state.src;
	const pos = state.pos;
	if (src.charCodeAt(pos) !== 0x3c || !/^<math[\s>]/i.test(src.slice(pos, pos + 6))) return false;
	const end = src.toLowerCase().indexOf('</math>', pos);
	if (end < 0) return false;
	const stop = end + '</math>'.length;
	const html = sanitizeMathML(src.slice(pos, stop));
	if (!html) return false;
	if (!silent) {
		const token = state.push('mathml', '', 0);
		token.content = html;
	}
	state.pos = stop;
	return true;
}

/** a paragraph that is only "$$ ... $$" over several lines (or "\[ ... \]") */
/** @param {any} state @param {number} startLine @param {number} endLine @param {boolean} silent */
function blockMath(state, startLine, endLine, silent) {
	let pos = state.bMarks[startLine] + state.tShift[startLine];
	const first = state.src.slice(pos, state.eMarks[startLine]);
	const open = first.startsWith('$$') ? '$$' : first.startsWith('\\[') ? '\\[' : '';
	if (!open || state.sCount[startLine] - state.blkIndent >= 4) return false;
	const close = CLOSE[open];
	let line = startLine;
	let body = first.slice(open.length);
	let found = body.includes(close) ? body.lastIndexOf(close) : -1;
	if (found >= 0 && body.slice(found + close.length).trim()) return false; // text after the formula: inline
	while (found < 0 && ++line < endLine) {
		pos = state.bMarks[line] + state.tShift[line];
		const text = state.src.slice(pos, state.eMarks[line]);
		if (text.includes(close)) {
			if (text.slice(text.lastIndexOf(close) + close.length).trim()) return false;
			body += '\n' + text.slice(0, text.lastIndexOf(close));
			found = 0;
		} else body += '\n' + text;
	}
	if (found < 0) return false;
	if (found > 0 && line === startLine) body = body.slice(0, found);
	if (silent) return true;
	const token = state.push('math_block', 'math', 0);
	token.block = true;
	token.content = body.trim();
	token.map = [startLine, line + 1];
	token.markup = open;
	state.line = line + 1;
	return true;
}

/** @param {any} md a MarkdownIt instance */
export default function markdownMath(md) {
	md.inline.ruler.before('escape', 'math_inline', inlineMath);
	md.inline.ruler.before('escape', 'mathml', inlineMathML);
	md.block.ruler.after('blockquote', 'math_block', blockMath, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });
	md.renderer.rules.mathml = (/** @type {any[]} */ tokens, /** @type {number} */ i) => tokens[i].content;
	md.renderer.rules.math_inline = (/** @type {any[]} */ tokens, /** @type {number} */ i) => typeset(tokens[i].content, tokens[i].meta.display);
	md.renderer.rules.math_block = (/** @type {any[]} */ tokens, /** @type {number} */ i) => `<div class="math-block">${typeset(tokens[i].content, true)}</div>\n`;
}
