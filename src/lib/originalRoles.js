/**
 * The roles of those who worked on a text before it came here, kept apart from The Exegeezer's own authors and editors.
 * A credit only: it gives no one any say over the text. `field` is the imported-details field naming who held it
 * (with their years in `<field>Years`); `catalogue` is the role as a library's catalogue words it. A new role also
 * needs adding to `text_credit`'s check constraint (db/schema.js).
 */
export const ORIGINAL_ROLES = /** @type {const} */ ([
	{ role: 'original_editor', label: 'Original Editor', field: 'originalEditor', catalogue: 'Editor' },
	{ role: 'original_compiler', label: 'Original Compiler', field: 'originalCompiler', catalogue: 'Compiler' },
	{ role: 'original_translator', label: 'Original Translator', field: 'originalTranslator', catalogue: 'Translator' },
	{ role: 'original_illustrator', label: 'Original Illustrator', field: 'originalIllustrator', catalogue: 'Illustrator' },
	{ role: 'original_introduction_writer', label: 'Original Introduction Writer', field: 'originalIntroductionWriter', catalogue: 'Author of introduction, etc.' },
	{ role: 'original_commentator', label: 'Original Commentator', field: 'originalCommentator', catalogue: 'Commentator' },
	{ role: 'original_annotator', label: 'Original Annotator', field: 'originalAnnotator', catalogue: 'Annotator' }
]);
