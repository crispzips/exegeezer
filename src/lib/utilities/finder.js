/**
 * The finder: which paragraphs of a text contain what is searched for.
 *
 * A query is words, "quoted phrases" and /regular expressions/, joined by AND (which may be left out) and OR, AND binding
 * first; parentheses regroup. AND and OR are operators only in capitals.
 *
 * - A word is found anywhere, inside longer words too. Capitals and accents (with Greek breathings, Hebrew points and
 *   Arabic vowel marks) are ignored.
 * - A quoted phrase is whole words, side by side in that order; punctuation and line breaks may fall between them.
 * - A regular expression is matched exactly as written (/…/i ignores capitals).
 */

/** accents of Latin, Greek and Cyrillic, Hebrew points and Arabic vowel marks (not the vowel signs of Indic scripts, which are letters) */
// eslint-disable-next-line no-misleading-character-class -- each mark is meant on its own
const MARKS = /[\u0300-\u036f\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0640\u064b-\u065f\u0670]/g;

/** a text as words and phrases are compared @param {string} s */
export const fold = (s) =>
	s
		.normalize('NFD')
		.replace(MARKS, '')
		.normalize('NFC')
		.toLowerCase()
		.replaceAll('ς', 'σ')
		.replaceAll('ſ', 's')
		.replace(/[‘’ʼ]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/\s+/g, ' ');

/** a paragraph's words without the Markdown around them @param {string} s */
export const plainText = (s) =>
	s
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // links and images: their words
		.replace(/\[\^[^\]\s]+\](?!:)/g, '') // footnote marks
		.replace(/^\s{0,3}(#{1,6}|>+|[-+*]|\d+\.)\s+/gm, '')
		.replace(/[*`~]+/g, '')
		.replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, '');

/** @typedef {(raw: string, folded: string) => boolean} Test whether a paragraph matches: `raw` as written, `folded` for words */
/** @typedef {[number, number]} Span a place in a text: from, to */
/** @typedef {(text: string) => Span[]} Spans where a term is found in a text */
/** @typedef {{ type: 'and' | 'or' | '(' | ')' } | { type: 'term', test: Test, spans: Spans }} Token */

/**
 * A text as `change` rewrites it (a letter and its marks at a time), with where each part of the result was in the text.
 * @param {string} text @param {(piece: string) => string} change
 */
function mapped(text, change) {
	let out = '';
	/** @type {number[]} */
	const from = [];
	/** @type {number[]} */
	const to = [];
	for (const { 0: piece, index } of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
		let next = change(piece);
		if (next === ' ' && out.endsWith(' ')) next = '';
		if (!next && to.length) to[to.length - 1] = index + piece.length; // (a dropped mark belongs to what it follows)
		for (let i = 0; i < next.length; i++) {
			from.push(index);
			to.push(index + piece.length);
		}
		out += next;
	}
	return { out, from, to };
}

/** where a pattern is found in a text, as `change` reads it @param {RegExp} re @param {(piece: string) => string} change @returns {Spans} */
const spansOf = (re, change) => {
	const every = new RegExp(re.source, `${re.flags}g`);
	return (text) => {
		const { out, from, to } = mapped(text, change);
		return [...out.matchAll(every)].filter((m) => m[0]).map((m) => [from[m.index], to[m.index + m[0].length - 1]]);
	};
};

const escape = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** in scripts written without spaces, a phrase has no word edges to keep to */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** @param {string} phrase @returns {{ test: Test, spans: Spans } | null} */
function phraseTest(phrase) {
	const words = fold(phrase).trim().split(' ').filter(Boolean);
	if (!words.length) return null;
	const whole = words.join(' ');
	const edge = (/** @type {string} */ c) => /[\p{L}\p{N}]/u.test(c) && !UNSPACED.test(c);
	const before = edge(whole[0]) ? '(?<![\\p{L}\\p{M}\\p{N}])' : '';
	const after = edge(whole[whole.length - 1]) ? '(?![\\p{L}\\p{M}\\p{N}])' : '';
	const re = new RegExp(before + words.map(escape).join('[^\\p{L}\\p{M}\\p{N}]+') + after, 'u');
	return { test: (_, folded) => re.test(folded), spans: spansOf(re, fold) };
}

/** a /pattern/flags at the head of what is left of a query, ending at a space, a parenthesis or the end */
const REGEX = /^\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\[])+)\/([imsu]*)(?=[\s()]|$)/;

/** @param {string} query @returns {Token[]} */
function tokens(query) {
	/** @type {Token[]} */
	const out = [];
	let rest = query;
	while ((rest = rest.trimStart())) {
		let m;
		if (rest[0] === '(' || rest[0] === ')') {
			out.push({ type: /** @type {'(' | ')'} */ (rest[0]) });
			rest = rest.slice(1);
		} else if ((m = /^["“”]([^"“”]*)["“”]?/.exec(rest))) {
			// (a phrase still being typed counts as closed)
			const phrase = phraseTest(m[1]);
			if (phrase) out.push({ type: 'term', ...phrase });
			rest = rest.slice(m[0].length);
		} else if ((m = REGEX.exec(rest))) {
			const re = new RegExp(m[1].normalize('NFC'), m[2].includes('u') ? m[2] : `${m[2]}u`);
			out.push({ type: 'term', test: (raw) => re.test(raw), spans: spansOf(re, (piece) => piece.normalize('NFC')) });
			rest = rest.slice(m[0].length);
		} else {
			const word = /** @type {RegExpExecArray} */ (/^[^\s()"“”]+/.exec(rest))[0];
			if (word === 'AND') out.push({ type: 'and' });
			else if (word === 'OR') out.push({ type: 'or' });
			else {
				const sought = fold(word);
				out.push({ type: 'term', test: (_, folded) => folded.includes(sought), spans: spansOf(new RegExp(escape(sought), 'u'), fold) });
			}
			rest = rest.slice(word.length);
		}
	}
	return out;
}

/**
 * What a query asks for. A half-typed query (a trailing AND, a parenthesis not yet closed) asks for as much as is there.
 * @param {string} query
 * @returns {{ test: Test | null, error: string, spans: Spans }} `test` is null when nothing is asked for (or the query can't be
 * read); `spans` is where any of the terms are found in a text, in order and not overlapping
 */
export function parseQuery(query) {
	/** @type {Token[]} */
	let list;
	try {
		list = tokens(query);
	} catch {
		return { test: null, error: 'That regular expression can’t be read.', spans: () => [] };
	}
	let at = 0;

	/** @returns {Test | null} */
	const either = () => {
		let test = both();
		while (list[at]?.type === 'or') {
			at++;
			const a = test;
			const b = both();
			test = a && b ? (raw, folded) => a(raw, folded) || b(raw, folded) : (a ?? b);
		}
		return test;
	};
	/** @returns {Test | null} */
	const both = () => {
		/** @type {Test | null} */
		let test = null;
		while (at < list.length && list[at].type !== 'or' && list[at].type !== ')') {
			const token = list[at++];
			if (token.type === 'and') continue;
			const a = test;
			let b = null;
			if (token.type === 'term') b = token.test;
			else {
				b = either();
				if (list[at]?.type === ')') at++;
			}
			test = a && b ? (raw, folded) => a(raw, folded) && b(raw, folded) : (a ?? b);
		}
		return test;
	};

	let test = either();
	// (a closing parenthesis with nothing open is passed over)
	while (at < list.length) {
		at++;
		const a = test;
		const b = either();
		test = a && b ? (raw, folded) => a(raw, folded) && b(raw, folded) : (a ?? b);
	}
	/** @type {Spans} */
	const spans = (text) => {
		/** @type {Span[]} */
		const out = [];
		for (const [from, to] of list.flatMap((t) => (t.type === 'term' ? t.spans(text) : [])).sort((a, b) => a[0] - b[0])) {
			const last = out.at(-1);
			if (last && from <= last[1]) last[1] = Math.max(last[1], to);
			else out.push([from, to]);
		}
		return out;
	};
	return { test, error: '', spans };
}

/**
 * The paragraphs that match, under the headings they fall under (a heading with none of them is left out). With nothing asked
 * for, the whole list. The result remembers the list it was drawn from (`definedIn`), so that the footnotes and links of the
 * paragraphs shown still find their definitions.
 * @template {{ level?: number, text: string }} P
 * @param {P[]} list paragraphs and headings in the text's order
 * @param {Test | null} test
 * @param {boolean} markdown whether the words are Markdown
 * @returns {P[]}
 */
export function findParagraphs(list, test, markdown) {
	if (!test) return list;
	/** @type {P[]} */
	const out = [];
	/** the headings not yet written out, outermost first @type {P[]} */
	let over = [];
	for (const p of list) {
		const level = p.level ?? 0;
		if (level > 0) {
			over = [...over.filter((h) => (h.level ?? 0) < level), p];
			continue;
		}
		const raw = (markdown ? plainText(p.text) : p.text).normalize('NFC');
		if (test(raw, fold(raw))) {
			out.push(...over, p);
			over = [];
		}
	}
	return Object.defineProperty(out, 'definedIn', { value: list });
}
