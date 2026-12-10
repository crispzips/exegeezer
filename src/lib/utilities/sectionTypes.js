/**
 * The typology of sections: one flat list of types. Front matter and back matter are groups of sections (a top-level
 * section flagged `frontmatter` or `backmatter`, see matter.js), not kinds of type: a type is not tied to either.
 *
 *   paratext types (for a section inside front or back matter, at any depth): table of contents, acknowledgements,
 *     preface, editor's letter, abstract / summary, keywords, title, copyright / imprint, accolades / blurbs,
 *     frontispiece, dedication, epigraph, list of figures, list of tables, list of abbreviations, foreword, index,
 *     glossary, bibliography, list of research sites, appendix, endnotes
 *   text types (for any section): introductory, contextualizing, argumentative, historiographic / discursive,
 *     evidentiary, color-commentative, paragraph bundle (loose paragraphs: see typedSections.js)
 *
 * A section's type is kept as a `sectionType` slug on its header. A type does not change the section's title, which
 * stays its header text.
 */

/** @typedef {{ slug: string, label: string, paratext: boolean }} SectionType */

/** @type {readonly SectionType[]} */
export const SECTION_TYPES = Object.freeze([
	{ slug: 'table-of-contents', label: 'Table of Contents', paratext: true },
	{ slug: 'acknowledgements', label: 'Acknowledgements', paratext: true },
	{ slug: 'preface', label: 'Preface', paratext: true },
	{ slug: 'editors-letter', label: "Editor's Letter", paratext: true },
	{ slug: 'abstract', label: 'Abstract/Summary', paratext: true },
	{ slug: 'keywords', label: 'Keywords', paratext: true },
	{ slug: 'title', label: 'Title', paratext: true },
	{ slug: 'copyright', label: 'Copyright/Imprint', paratext: true },
	{ slug: 'accolades', label: 'Accolades/Blurbs', paratext: true },
	{ slug: 'frontispiece', label: 'Frontispiece', paratext: true },
	{ slug: 'dedication', label: 'Dedication', paratext: true },
	{ slug: 'epigraph', label: 'Epigraph', paratext: true },
	{ slug: 'list-of-figures', label: 'List of Figures', paratext: true },
	{ slug: 'list-of-tables', label: 'List of Tables', paratext: true },
	{ slug: 'list-of-abbreviations', label: 'List of Abbreviations', paratext: true },
	{ slug: 'foreword', label: 'Foreword', paratext: true },

	{ slug: 'index', label: 'Index', paratext: true },
	{ slug: 'glossary', label: 'Glossary', paratext: true },
	{ slug: 'bibliography', label: 'Bibliography', paratext: true },
	{ slug: 'research-sites', label: 'List of Research Sites', paratext: true },
	{ slug: 'appendix', label: 'Appendix', paratext: true },
	{ slug: 'endnotes', label: 'Endnotes', paratext: true },

	{ slug: 'introductory', label: 'Introductory', paratext: false },
	{ slug: 'contextualizing', label: 'Contextualizing', paratext: false },
	{ slug: 'argumentative', label: 'Argumentative', paratext: false },
	{ slug: 'historiographic', label: 'Historiographic / discursive', paratext: false },
	{ slug: 'evidentiary', label: 'Evidentiary', paratext: false },
	{ slug: 'color-commentative', label: 'Color-commentative', paratext: false },
	// holds paragraphs that belong to no section of their own (dangling ones, or those left behind when others are made a section)
	{ slug: 'paragraph-bundle', label: 'Paragraph bundle', paratext: false }
]);

/** The type of a section that only holds loose paragraphs. */
export const BUNDLE_TYPE = 'paragraph-bundle';

/** The kinds of type in the order a chooser shows them, with their names. */
export const TYPE_KINDS = /** @type {readonly { paratext: boolean, label: string }[]} */ (
	Object.freeze([
		{ paratext: true, label: 'Front and back matter' },
		{ paratext: false, label: 'Text' }
	])
);

const BY_SLUG = new Map(SECTION_TYPES.map((t) => [t.slug, t]));

/** @param {unknown} slug @returns {SectionType | null} the type with that slug, if there is one */
export const typeOf = (slug) => (typeof slug === 'string' ? (BY_SLUG.get(slug) ?? null) : null);

/** @param {unknown} slug @returns {slug is string} whether it names a type */
export const isSectionType = (slug) => typeOf(slug) !== null;

/** @param {boolean} paratext @returns {SectionType[]} */
export const typesOf = (paratext) => SECTION_TYPES.filter((t) => t.paratext === paratext);

/** Whether a type is for sections inside front or back matter. @param {unknown} slug */
export const isParatext = (slug) => typeOf(slug)?.paratext === true;

/** The name of a type, or '' when there is none. @param {unknown} slug */
export const labelOf = (slug) => typeOf(slug)?.label ?? '';
