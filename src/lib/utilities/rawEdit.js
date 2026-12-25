/** Writing in raw view: the Markdown or JSON being typed, read back into the text's list of items. */
import { splitParagraphs } from './splitParagraphs.js';
import { buildSections } from './buildSections.js';

/** @typedef {{ id: string, text: string, level: number, frontmatter?: boolean, backmatter?: boolean, sectionType?: string, title?: string, description?: string, tags?: string[], originalIndex?: number }} RawItem */

/**
 * The text as Markdown: its paragraphs as written, a blank line between. A paragraph whose lines would be read back as
 * paragraphs of their own has each line break written as Markdown's, a backslash at the line's end.
 * @param {{ text: string }[]} items
 */
export const markdownOf = (items) => items.map(({ text }) => (text.includes('\n') && splitParagraphs(text, true).length > 1 ? text.replace(/\n/g, '\\\n') : text)).join('\n\n');

/**
 * The text as JSON: a hierarchy. A section is `{ title, children }` (and its `level` where that is not how deep it lies), a
 * paragraph is `{ text }` (with its `title` and `description` where it has them). Ids and front and back matter are not shown.
 * @param {any[]} items
 */
export const jsonOf = (items) => {
	/** @param {import('./buildSections.js').SectionChild[]} list @param {number} depth @returns {any[]} */
	const nodes = (list, depth) =>
		list.map((n) =>
			n.kind === 'section'
				? { ...(n.level !== depth ? { level: n.level } : {}), title: n.title, children: nodes(n.children, depth + 1) }
				: { text: n.paragraph.text, ...(n.paragraph.title ? { title: n.paragraph.title } : {}), ...(n.paragraph.description ? { description: n.paragraph.description } : {}) }
		);
	return JSON.stringify(nodes(buildSections(items), 1), null, 2);
};

/**
 * Give typed Markdown's paragraphs the ids of the paragraphs they replace, so that what is unchanged stays itself (comments,
 * reading progress and the rest stay attached). Paragraphs unchanged at the start and the end are matched by their words;
 * what lies between is matched by place, so a paragraph reworded keeps its id.
 * @param {RawItem[]} old
 * @param {{ text: string, level: number, title?: string, description?: string }[]} typed
 * @param {boolean} [own] the typed paragraphs' titles and descriptions are theirs (a paragraph without one has none); otherwise it keeps the old one's
 * @returns {RawItem[]}
 */
function withIds(old, typed, own = false) {
	const same = (/** @type {RawItem} */ a, /** @type {{ text: string, level: number }} */ b) => a.text === b.text && (a.level ?? 0) === b.level;
	let head = 0;
	while (head < old.length && head < typed.length && same(old[head], typed[head])) head++;
	let tail = 0;
	while (tail < old.length - head && tail < typed.length - head && same(old[old.length - 1 - tail], typed[typed.length - 1 - tail])) tail++;
	return typed.map((p, i) => {
		// the unchanged start, the unchanged end, and in between, place by place
		const from = i < head ? i : i >= typed.length - tail ? old.length - (typed.length - i) : i < old.length - tail ? i : -1;
		const kept = from >= 0 ? old[from] : undefined;
		return { id: kept?.id ?? crypto.randomUUID(), text: p.text, level: p.level, frontmatter: !!kept?.frontmatter && p.level > 0, backmatter: !!kept?.backmatter && p.level > 0, ...(p.level > 0 && kept?.sectionType ? { sectionType: kept.sectionType } : {}), ...(p.level > 0 && kept?.description ? { description: kept.description } : {}), ...(p.level > 0 && kept?.tags?.length ? { tags: kept.tags } : {}), ...(p.level === 0 && (own ? p.title : kept?.title) ? { title: own ? p.title : kept?.title } : {}), ...(p.level === 0 && (own ? p.description : kept?.description) ? { description: own ? p.description : kept?.description } : {}) };
	});
}

/**
 * Typed Markdown as a list of items.
 * @param {string} source
 * @param {RawItem[]} old the items being edited
 * @returns {{ items: RawItem[] } | { error: string }}
 */
export function itemsFromMarkdown(source, old) {
	const markdown = /^\s*#{1,6}\s/m.test(source);
	const typed = splitParagraphs(source, markdown);
	const items = withIds(old, typed).map((p, i) => ({ ...p, originalIndex: i }));
	return { items };
}

const PARAGRAPH_KEYS = ['text', 'title', 'description'];
const SECTION_KEYS = ['level', 'title', 'children'];

/**
 * Typed JSON as a list of items, if it is a hierarchy as `jsonOf` makes: a list of sections (`title`, `children` and, if it
 * is not how deep the section lies, its header `level`) and paragraphs (`text`, and a `title` and `description` if it has them).
 * @param {string} source
 * @param {RawItem[]} old the items being edited, whose ids and front and back matter the typed ones keep
 * @returns {{ items: RawItem[] } | { error: string }}
 */
export function itemsFromJson(source, old) {
	/** @type {any} */
	let data;
	try {
		data = JSON.parse(source);
	} catch (e) {
		return { error: e instanceof Error ? e.message : 'Not valid JSON' };
	}
	if (!Array.isArray(data)) return { error: 'The text is a list: [ … ] of sections and paragraphs' };
	/** @type {{ text: string, level: number, title?: string, description?: string }[]} */
	const flat = [];
	/** @param {any[]} list @param {number} depth @param {number} above the level of the section these are in @param {string} where @returns {string | null} an error */
	const read = (list, depth, above, where) => {
		for (const [i, n] of list.entries()) {
			const at = `${where}${i + 1}`;
			if (!n || typeof n !== 'object' || Array.isArray(n)) return `${at} is not an object`;
			if ('children' in n) {
				const stray = Object.keys(n).find((k) => !SECTION_KEYS.includes(k));
				if (stray) return `${at}: "${stray}" isn't something a section has (it has ${SECTION_KEYS.map((k) => `"${k}"`).join(', ')})`;
				if (typeof n.title !== 'string' || !n.title.trim()) return `${at} is a section: it needs a "title" (a string)`;
				if (!Array.isArray(n.children)) return `${at}: "children" is a list`;
				const level = n.level ?? depth;
				if (!Number.isInteger(level) || level < 1 || level > 6) return `${at}: a section's level is from 1 to 6 (sections lie at most six deep)`;
				if (level <= above) return `${at}: a section inside a level ${above} section has a level below it, not ${level}`;
				flat.push({ text: `${'#'.repeat(level)} ${n.title.trim()}`, level });
				const err = read(n.children, depth + 1, level, `${at}.`);
				if (err) return err;
			} else {
				const stray = Object.keys(n).find((k) => !PARAGRAPH_KEYS.includes(k));
				if (stray) return `${at}: "${stray}" isn't something a paragraph has (it has ${PARAGRAPH_KEYS.map((k) => `"${k}"`).join(', ')}; a section has "children")`;
				if (typeof n.text !== 'string') return `${at} is a paragraph: it needs "text" (a string)`;
				for (const field of ['title', 'description']) if (n[field] !== undefined && typeof n[field] !== 'string') return `${at}: "${field}" is a string`;
				flat.push({ text: n.text, level: 0, ...(n.title ? { title: n.title } : {}), ...(n.description ? { description: n.description } : {}) });
			}
		}
		return null;
	};
	const error = read(data, 1, 0, '');
	if (error) return { error };
	return { items: withIds(old, flat, true).map((p, i) => ({ ...p, originalIndex: i })) };
}
