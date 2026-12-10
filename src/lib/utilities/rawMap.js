/**
 * Where the text's sections and paragraphs are in raw view's source (Markdown or JSON), for its table of contents and minimaps.
 * Read from the source as it is on the page, typed changes and all, so that they keep up with the typing.
 */
import { jsonTokens } from './rawTokens.js';
import { sectionColor } from './sectionColor.js';

/**
 * A section (a header and what lies under it, the sections below it included) or a paragraph, as a stretch of the source.
 * `start` is where it begins and `end` just past its last character, in characters; `level` is a section's header level.
 * @typedef {{ kind: 'section' | 'paragraph', level: number, title: string, start: number, end: number, path: string[] }} RawNode
 */

/** @param {string} text @param {number} at where to start looking back from: the place just past the last character that is not blank */
const trimmedEnd = (text, at) => {
	let i = at;
	while (i > 0 && /\s/.test(text[i - 1])) i--;
	return i;
};

/** a title as the table of contents shows it: no emphasis marks @param {string} title */
const plainTitle = (title) => title.replace(/[*_`]/g, '').trim();

/** @param {string} text @returns {RawNode[]} */
function markdownNodes(text) {
	/** @type {RawNode[]} */
	const nodes = [];
	/** @type {RawNode[]} the sections still open */
	const open = [];
	/** @type {RawNode | null} the paragraph being read */
	let para = null;
	let fence = '';
	let pos = 0;
	/** @param {number} at */
	const endPara = (at) => {
		if (para) para.end = trimmedEnd(text, at);
		para = null;
	};
	for (const line of text.split('\n')) {
		const start = pos;
		pos += line.length + 1;
		const f = /^\s*(`{3,}|~{3,})/.exec(line);
		// inside a code block, everything belongs to the paragraph it is
		if (fence) {
			if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = '';
			continue;
		}
		const header = /^(#{1,6})\s+(\S.*)$/.exec(line);
		if (!f && header) {
			endPara(start);
			while (open.length && open[open.length - 1].level >= header[1].length) /** @type {RawNode} */ (open.pop()).end = trimmedEnd(text, start);
			/** @type {RawNode} */
			const section = { kind: 'section', level: header[1].length, title: plainTitle(header[2]), start, end: text.length, path: [] };
			nodes.push(section);
			open.push(section);
		} else if (!line.trim()) endPara(start);
		else {
			if (!para) nodes.push((para = { kind: 'paragraph', level: 0, title: '', start: start + line.length - line.trimStart().length, end: text.length, path: [] }));
			if (f) fence = f[1];
		}
	}
	endPara(text.length);
	for (const s of open) s.end = trimmedEnd(text, text.length);
	return nodes;
}

/** a JSON string or number as what it is @param {string} token */
const valueOf = (token) => {
	try {
		return JSON.parse(token);
	} catch {
		return token;
	}
};

/** @param {string} text @returns {RawNode[]} */
function jsonNodes(text) {
	/** @type {{ type: 'obj' | 'arr', node?: RawNode & { kind: any }, vals: Record<string, any>, section: boolean }[]} */
	const stack = [];
	/** @type {(RawNode & { kind: any })[]} */
	const nodes = [];
	/** @type {string | null} */
	let key = null;
	let pos = 0;
	for (const [t, kind] of jsonTokens(text)) {
		const at = pos;
		pos += t.length;
		if (kind === 'punct') {
			if (t === '{') {
				const node = { kind: null, level: 0, title: '', start: at, end: at, path: [] };
				nodes.push(node);
				stack.push({ type: 'obj', node, vals: {}, section: false });
				key = null;
			} else if (t === '[') {
				stack.push({ type: 'arr', vals: {}, section: false });
				key = null;
			} else if (t === '}' || t === ']') {
				const frame = stack.pop();
				if (frame?.type === 'obj' && frame.node) {
					const node = frame.node;
					node.end = at + 1;
					if (frame.section) {
						node.kind = 'section';
						node.title = plainTitle(String(frame.vals.title ?? ''));
						// a section is as deep as the sections around it, unless it says otherwise
						const depth = stack.filter((f) => f.type === 'obj' && f.section).length;
						node.level = Number.isInteger(frame.vals.level) ? frame.vals.level : depth + 1;
					} else if ('text' in frame.vals) node.kind = 'paragraph';
				}
				key = null;
			}
			continue;
		}
		const top = stack[stack.length - 1];
		if (top?.type !== 'obj') continue;
		if (kind === 'key') {
			key = String(valueOf(t));
			if (key === 'children') top.section = true;
		} else if (key !== null && (kind === 'string' || kind === 'number')) {
			top.vals[key] = valueOf(t);
			key = null;
		}
	}
	return nodes.filter((n) => n.kind);
}

/**
 * The sections and paragraphs of the source, in the order they come, each section with the titles of the sections around it.
 * @param {string} text
 * @param {'md' | 'json'} format
 * @returns {RawNode[]}
 */
export function rawNodes(text, format) {
	const nodes = format === 'json' ? jsonNodes(text) : markdownNodes(text);
	/** @type {RawNode[]} */
	const trail = [];
	for (const n of nodes) {
		if (n.kind !== 'section') continue;
		while (trail.length && trail[trail.length - 1].end <= n.start) trail.pop();
		trail.push(n);
		n.path = trail.map((t) => t.title);
	}
	return nodes;
}

/**
 * The sections as an outline, for the table of contents and the minimaps: each with the colour it has in every view (the top
 * level's accent, darker for each level down), how deep it hangs and the row of the section it hangs from. Colour coding starts
 * at the top level, or at the one below it when the text has just the one chapter.
 * @param {RawNode[]} nodes
 */
export function outline(nodes) {
	const heads = nodes.filter((n) => n.kind === 'section');
	const levels = heads.map((n) => n.level);
	const present = [...new Set(levels)].sort((x, y) => x - y);
	const tint = present.length > 1 && levels.filter((lv) => lv === present[0]).length === 1 ? present[1] : (present[0] ?? 0);
	const shadeOf = (/** @type {number} */ lv) => present.indexOf(lv) - present.indexOf(tint);
	const shadeMax = Math.max(present.length - 1 - present.indexOf(tint), 0);
	let chapter = -1;
	/** @type {number[]} */
	const stack = [];
	const rows = heads.map((node, i) => {
		if (node.level === tint) chapter++;
		while (stack.length && heads[stack[stack.length - 1]].level >= node.level) stack.pop();
		const parent = stack.length ? stack[stack.length - 1] : -1;
		const depth = stack.length;
		stack.push(i);
		const color = node.level < tint ? 'var(--color-taupe4)' : sectionColor(Math.max(chapter, 0), shadeOf(node.level), shadeMax);
		return { node, color, parent, depth, chapter: Math.max(chapter, 0), lane: present.indexOf(node.level) };
	});
	return { rows, lanes: Math.max(present.length, 1), tint };
}
