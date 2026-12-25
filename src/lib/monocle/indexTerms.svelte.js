import { getContext, setContext, tick } from 'svelte';
import { listParagraphs, parseIndex, parseTerms } from '#lib/utilities/bookIndex.js';
import { fold, parseQuery, plainText } from '#lib/utilities/finder.js';
import { renderMarkdown, definitionsOf } from '#lib/utilities/renderMarkdown.js';

/**
 * The open text's index, glossary and list of abbreviations made hypertext, offered to whatever draws front and back
 * matter: a term found in the text is a link that asks the finder for it.
 */

const KEY = Symbol('indexTerms');

/** @typedef {{ id: string, text: string, level?: number, sectionType?: string }} Paragraph */

/** @param {import('./monocle.svelte.js').Monocle} monocle */
export function provideIndexTerms(monocle) {
	const { doc } = monocle;
	/** the text's paragraphs as the finder reads them (worked out only when an index is opened) */
	const searched = $derived(
		doc.shown
			.filter((p) => !p.level)
			.map((p) => {
				const raw = (doc.markdown ? plainText(p.text) : p.text).normalize('NFC');
				return { raw, folded: fold(raw) };
			})
	);
	const isFound = (/** @type {string} */ query) => {
		const { test } = parseQuery(query);
		return !!test && searched.some((p) => test(p.raw, p.folded));
	};

	const terms = {
		/**
		 * What to draw for the paragraphs of a section that list terms: their HTML and the terms to link in each.
		 * @param {{ sectionType?: string, paragraphs: Paragraph[] }} section
		 */
		of(section) {
			const kinds = listParagraphs(section);
			const list = section.paragraphs.filter((p) => kinds.has(p.id));
			const entries = new Map();
			// (each kind of list is read through on its own: an index's sub-entry may be a paragraph after its heading)
			for (const kind of new Set(kinds.values())) {
				const texts = list.filter((p) => kinds.get(p.id) === kind);
				const words = texts.map((p) => p.text);
				const read = kind === 'index' ? parseIndex(words) : parseTerms(words, kind === 'list-of-abbreviations');
				texts.forEach((p, i) => entries.set(p.id, read[i]));
			}
			const defs = definitionsOf(section.paragraphs);
			return new Map(
				list.map((p) => [
					p.id,
					{
						html: doc.markdown ? renderMarkdown(p.text, defs, `index-${p.id}`) : escape(p.text),
						markdown: doc.markdown,
						// (a term the text does not have keeps its place, so that the ones after it are found in theirs)
						entries: entries.get(p.id).map((/** @type {import('#lib/utilities/bookIndex.js').Entry} */ e) => (isFound(e.query) ? e : { ...e, query: '' }))
					}
				])
			);
		},
		/** show only the paragraphs that have a term @param {string} query */
		async open(query) {
			doc.query = query;
			doc.finderOpen = true;
			await tick();
			// (what is found is read from the top, not from wherever the index was)
			const first = monocle.edits.mainPane?.querySelector('[data-para], [data-node]');
			first?.scrollIntoView({ block: 'center' });
		}
	};
	setContext(KEY, terms);
}

/** @returns {{ of: (section: { sectionType?: string, paragraphs: Paragraph[] }) => Map<string, { html: string, markdown: boolean, entries: import('#lib/utilities/bookIndex.js').Entry[] }>, open: (query: string) => void } | undefined} */
export const useIndexTerms = () => getContext(KEY);

const escape = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
