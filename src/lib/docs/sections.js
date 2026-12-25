/**
 * The app's documentation (a first draft), as sections. Each section has an `id` (what links point at), a `title`, the
 * `terms` that link to it (the labels of properties and the keywords in tooltips: see `termSegments`), and a Markdown `body`.
 * Sections nest: `parent` is the id of the section one is inside (null at the top), and a section's children follow it in this
 * order in the Help tab's contents.
 *
 * @typedef {{ id: string, parent: string | null, title: string, terms: string[], body: string }} DocSection
 */

/** @type {DocSection[]} */
export const SECTIONS = [
	{
		id: 'interfaces',
		parent: null,
		title: 'Interfaces',
		terms: ['interfaces'],
		body: `Exegeezer has four interfaces, each a page of its own. The buttons at the bottom of the menu column, on the right of every page, go between them: [Superscript](#help-superscript) (where texts are read and written), [Profile](#help-profile) (your own things), [Community](#help-community) (other people) and [Search](#help-search) (looking through what is public).

Several of them show a list of things as either a list or icons: see [List and icon views](#help-list-icon).`
	},
	{
		id: 'superscript',
		parent: 'interfaces',
		title: 'Superscript',
		terms: ['superscript'],
		body: `The interface where texts are read, written and commented on, at the page called Texts in the menu. Each open text has a [tab](#help-tabs). A text is shown in a [view](#help-views) and worked on in a [mode](#help-modes), and the settings of the whole text are in its [Text settings](#help-text-settings) window. This Help is a tab of Superscript too.

Signed out, Superscript shows an example text that can be read but not changed.`
	},
	{
		id: 'profile',
		parent: 'interfaces',
		title: 'Profile',
		terms: ['profile'],
		body: `Your own page, in tabs:

- **Profile**: who you are, your name, and counts of what you have.
- **Texts** and **Commentaries**: everything you have written. Each can be opened in Superscript, or have its settings changed here.
- **Personae**: the names you write under. Your default persona's name can't be changed; you can make others.
- **Tags**: the tags you have used.
- **Requests**: what is waiting for your agreement, such as being added as an author or editor, and your renunciations. The tab shows how many are waiting.
- **Circulation**: texts circulated to you, and your groups, which only you and administrators can see the members of. To circulate a text to a group, use its [Circulate to](#help-circulate-to) setting.
- **Settings**: how the app looks and behaves, and your password.`
	},
	{
		id: 'community',
		parent: 'interfaces',
		title: 'Community',
		terms: ['community'],
		body: `Other users and personae. A search box at the top finds users and personae, and below it rows of them can be browsed, each scrolling sideways. A user's page, or a persona's, opens from any of them. Results can be shown as a [list or as icons](#help-list-icon).

There is no chat: people communicate only through texts and commentaries.`
	},
	{
		id: 'search',
		parent: 'interfaces',
		title: 'Search',
		terms: ['search'],
		body: `Looks through everything that is public, in two tabs: [Outside resources](#help-search-outside), and Exegeezer (the logo), which holds the tabs for what is on exegeezer itself: [Authority](#help-search-authority), [Texts](#help-search-texts), [Commentaries](#help-search-commentaries), [Personae](#help-search-personae), [Characters](#help-search-characters) and [Tags](#help-search-tags). It never lists a private text, a circulation, a group, an email address, a role or an email confirmation.

Each tab's tooltip, shown when the pointer is on its icon, links to its section here.`
	},
	{
		id: 'search-authority',
		parent: 'search',
		title: 'Search: Authority',
		terms: [],
		body: `Everything that belongs to The Exegeezer, the app's own account and its authoritative store, in one table: its texts, commentaries, personae (the real authors, named as their texts name them), characters and tags (every tag of the authoritative, global tag sets is the exegeezer's, used or not, and says which set it is in). The first column says which each row is. The table can be searched, and filtered and sorted every way the other tabs can, by kind, tag, tag set, author or persona, status, visibility, publication year, uses and the day made. A text or commentary opens its details; a persona, character or tag opens its own tab, narrowed to it.`
	},
	{
		id: 'search-texts',
		parent: 'search',
		title: 'Search: Texts',
		terms: [],
		body: `Every public text, as a table that can be searched, filtered and sorted. A row opens the text's details. Commentaries are texts too, but they are listed in their own tab.`
	},
	{
		id: 'search-commentaries',
		parent: 'search',
		title: 'Search: Commentaries',
		terms: [],
		body: `Every public commentary, as a table that can be searched, filtered and sorted, in the same way as [Texts](#help-search-texts).`
	},
	{
		id: 'search-personae',
		parent: 'search',
		title: 'Search: Personae',
		terms: [],
		body: `Every public persona, the name a user writes under, as a table that can be searched, filtered and sorted.`
	},
	{
		id: 'search-characters',
		parent: 'search',
		title: 'Search: Characters',
		terms: [],
		body: `The characters that appear in public texts, as a table that can be searched, filtered and sorted. A row opens the character's story, its personae and the public texts it appears in. A character found only in private texts is not listed.`
	},
	{
		id: 'search-tags',
		parent: 'search',
		title: 'Search: Tags',
		terms: [],
		body: `The tags in use on public work. Choosing one shows the texts, commentaries, personae and characters it is on.`
	},
	{
		id: 'search-outside',
		parent: 'search',
		title: 'Search: Outside resources',
		terms: ['outside resources', 'outside library', 'outside libraries'],
		body: `Find a text in an outside library. Import saves it as your own draft; Preview opens it in Superscript, and it is yours to keep only if you claim it there, otherwise it is thrown away when you close its tab.

The column at the left lists the libraries exegeezer can search, in groups: Misc, Classical, Literary, Government, Coding and SciTechMed. A group's name works like a library's: clicking it chooses just that group's libraries, and holding cmd (or ctrl) while clicking adds them, or takes them away when all are already chosen. Clicking one chooses it alone; holding cmd (or ctrl) while clicking adds it to the choice or takes it away, and **All** chooses every one (when every one is chosen it reads **None**, and clears the choice). With several chosen, one search goes to all of them and each result shows which it came from. Filters narrow the results: **Structured text only** keeps texts with chapters and sections, **Full text only** keeps whole texts and leaves out single chapters or parts, and for some libraries there is a language.

**Other Resources**, under the column, replaces the search with the libraries exegeezer does not fetch from, because they ask for human visitors, need a key or a login, or have no public interface. Each says why, and links to how to get a text from it by hand, which can then be loaded from your computer.`
	},
	{
		id: 'list-icon',
		parent: 'interfaces',
		title: 'List and icon views',
		terms: ['list view', 'icon view'],
		body: 'Where a page lists things (your texts, the people found by a search), two buttons choose between a **list**, with a row each and their details in columns, and **icons**, a card each.'
	},
	{
		id: 'tabs',
		parent: 'superscript',
		title: 'Tabs',
		terms: ['tab', 'tabs', 'new tab', 'close tab'],
		body: `Up to ten texts are open at once, each in its own tab. Only the three most recently used keep their words in memory; the others (shown in italics) are saved and load again when you open them.

The **+** at the end of the strip (*New tab*) opens an empty tab, which offers to start a new text or load one. The **×** on a tab (*Close tab*) closes it, and closing a tab never loses anything: the text stays saved.

This Help is a tab too. It opens when you follow a link to it, and closing it leaves your texts as they were.`
	},
	{
		id: 'finder',
		parent: 'superscript',
		title: 'Finder',
		terms: ['finder'],
		body: `Searches the open text. While the Finder is open and something is typed in it, only the paragraphs that match are shown, under their headings, and the text can't be written into. Front and back matter are not searched.

In a section of front or back matter typed **Glossary** or **List of Abbreviations**, each term or abbreviation that the text has is a link to it in the same way. An abbreviation searches for itself or its unabridged form; its capitals are matched as written.

In one typed **Index**, each term that the text has is a link: clicking it opens the Finder on that term (the index's page numbers are not used). "law, natural", on one line or as a sub-entry, searches for the phrase "natural law"; a sub-entry under a name ("ethics" under "Kant, Immanuel" asks for "Kant" and "ethics"), or one such as "and custom", asks for both in one paragraph, in any order.

A **word** is found anywhere, inside longer words too, whatever its capitals and accents. Words side by side must all be in the paragraph, as must words joined by **AND**; with **OR** either will do. AND binds before OR, and parentheses regroup: \`(faith OR hope) AND charity\`. AND and OR count only in capitals.

**"Quotation marks"** ask for whole words, side by side in that order, whatever punctuation falls between them.

A **regular expression** is written between slashes, \`/colou?r/\`, and is matched exactly, capitals and accents included; \`/colou?r/i\` ignores capitals.

**Cmd+F** (**Ctrl+F**) opens the Finder, or returns to its field, in place of the browser's own find. What is found is highlighted in the text.

Closing the Finder, with its button, the × beside the field or the Escape key in the field, shows the whole text again.

**A regex primer.** A regular expression (regex) describes a *pattern* of characters, not one fixed string. Most characters stand for themselves: \`/cat/\` finds "cat", also inside "concatenate". A few have special meanings. \`.\` is any one character, so \`/c.t/\` finds "cat", "cot" and "cut".

Square brackets offer a choice of one character: \`/gr[ae]y/\` finds "gray" and "grey". A range is written with a hyphen, \`[a-z]\`, and \`^\` just inside the brackets means any character *but* these.

A quantifier says how often the thing before it may come: \`?\` once or not at all, \`*\` any number of times, \`+\` at least once, \`{2,4}\` two to four times. So \`/colou?r/\` finds both spellings. Parentheses group, and \`|\` means "or": \`/(un)?believ(e|able)/\`.

To search for a special character itself, put a backslash before it: \`/3\\.16/\`, \`/\\(sic\\)/\`, \`/and\\/or/\`. Each paragraph is searched on its own, so a pattern never runs from one into the next.

**Regex cheatsheet**

| Pattern | Finds |
|---|---|
| \`.\` | any one character but a line break |
| \`[abc]\` | a, b or c |
| \`[^abc]\` | any character but a, b or c |
| \`[a-z]\` | any one of a to z |
| \`\\d\` | a digit |
| \`\\w\` | an unaccented Latin letter, a digit or _ |
| \`\\s\` | a space or line break |
| \`\\D\` \`\\W\` \`\\S\` | anything but those |
| \`\\p{L}\` | a letter of any script |
| \`\\p{Lu}\` | a capital letter |
| \`\\p{Script=Greek}\` | a Greek character |
| \`^\` | the start of the paragraph |
| \`$\` | the end of the paragraph |
| \`\\b\` | the edge of a word (unaccented Latin letters only) |
| \`\\B\` | not at such an edge |
| \`x?\` | x once or not at all |
| \`x*\` | x any number of times, or none |
| \`x+\` | x once or more |
| \`x{3}\` | x exactly three times |
| \`x{2,}\` | x twice or more |
| \`x{2,4}\` | x two to four times |
| \`x+?\` \`x*?\` | as few as will do |
| \`a\\|b\` | a or b |
| \`(ab)\` | a group |
| \`(?:ab)\` | a group that is not remembered |
| \`(a)\\1\` | the same again as the first group |
| \`x(?=y)\` | x where y follows |
| \`x(?!y)\` | x where y does not follow |
| \`(?<=y)x\` | x where y comes before |
| \`(?<!y)x\` | x where y does not come before |

| After the closing slash | Does |
|---|---|
| \`i\` | ignores capitals |
| \`m\` | lets \`^\` and \`$\` match at each line |
| \`s\` | lets \`.\` match a line break |

| Example | Finds |
|---|---|
| \`/\\bart\\b/i\` | the word "art", not "heart" |
| \`/\\d+:\\d+/\` | a chapter and verse, such as 3:16 |
| \`/^And\\b/\` | paragraphs that begin with "And" |
| \`/\\?$/\` | paragraphs that end with a question |
| \`/\\b(\\w+) \\1\\b/i\` | a word written twice running |
| \`/love.{0,40}death/is\` | "love", then "death" soon after |`
	},
	{
		id: 'load-text',
		parent: 'superscript',
		title: 'Load text',
		terms: ['load text', 'load'],
		body: `The button at the top of the menu column that puts a text into the open tab: one of your own, or one from the web. It is not offered while there is no text to load into, and it does nothing in a published text (which can't be changed) or while [commenting](#help-mode-commenting). Signed out, it is closed.`
	},
	{
		id: 'map',
		parent: 'superscript',
		title: 'Map',
		terms: ['map'],
		body: `Opens a map of the whole text, to see where you are in it and to jump to a place. In [writing](#help-mode-writing) the map is also a place to work: its icon turns into a compass, and paragraphs and sections can be moved on it. In [beading](#help-beading-interface) the map shows the whole board of tiles.`
	},
	{
		id: 'views',
		parent: 'superscript',
		title: 'Views',
		terms: [],
		body: `A view is a way of showing a text, and which views there are depends on the interface the text belongs to: [stringing](#help-stringing) (linear texts) has five, and [beading](#help-beading-interface) (non-linear texts) has three. The view button in the menu shows the view in use; clicking it lists the views to choose from, and choosing one closes the list. Each tab remembers its own. A view only changes how a text is shown, never the text.`
	},
	{
		id: 'stringing',
		parent: 'views',
		title: 'Stringing',
		terms: ['stringing'],
		body: `The interface for linear texts: texts with a beginning and an end. Its views are [linear](#help-view-linear), [hierarchical](#help-view-hierarchical), [cascading](#help-view-cascading), [tree](#help-view-tree) and [raw](#help-view-raw). The button at the top of the menu switches to [beading](#help-beading-interface). A text's kind can't change, so switching leaves an open text where it is and opens another of the other kind, or an empty tab.`
	},
	{
		id: 'beading-interface',
		parent: 'views',
		title: 'Beading',
		terms: ['beading'],
		body: `The interface for non-linear texts: a board of tiles with a [bead](#help-beads) on each. A beadwork is begun by choosing the shape of its tiles, which it keeps for good: [hexadic](#help-view-hexadic), [triadic](#help-view-triadic) or [tetradic](#help-view-tetradic). See also [Beads and linkages](#help-beads) and [fog](#help-fog).`
	},
	{
		id: 'beading-menu',
		parent: 'beading-interface',
		title: 'Beading menu',
		terms: ['zoom in', 'zoom out', 'show every bead'],
		body: `In beading the menu has the [Map](#help-map) button and three buttons for the board: **Zoom in** and **Zoom out** change how large the tiles are, and **Show every bead** fits the whole board on the page. They appear once a beadwork is open.`
	},
	{
		id: 'view-linear',
		parent: 'stringing',
		title: 'Linear view',
		terms: ['linear view'],
		body: `The text from beginning to end, as one column of paragraphs, with comments beside them (they can be flipped to the other side). The menu has two settings for it, [Zoom](#help-zoom) and the [Table of contents](#help-table-of-contents).`
	},
	{
		id: 'zoom',
		parent: 'view-linear',
		title: 'Zoom',
		terms: ['zoom'],
		body: 'The magnifying glass under the view button in the linear view, not offered while reading. It opens a vertical slider, with a tick for each step, that makes the whole text (words, comments and all) smaller toward the bottom and larger toward the top. It is not [text appearance](#help-text-appearance), which changes only how the words are set.'
	},
	{
		id: 'table-of-contents',
		parent: 'view-linear',
		title: 'Table of contents',
		terms: ['table of contents', 'contents'],
		body: 'The button under the Zoom in the linear view, and under the md and json buttons in the raw view. It shows or hides a table of contents to the left of the text, listing its headers, indented by level, with the one in view marked; each is a link to its place. One setting serves both views. In writing mode the linear view\'s contents can be rearranged by dragging: a header drags its whole section, to a place between two rows or onto the middle of a row (to go at the end of that section); sections and paragraphs dragged from the text can be dropped on it too.'
	},
	{
		id: 'view-hierarchical',
		parent: 'stringing',
		title: 'Hierarchical view',
		terms: ['hierarchical view'],
		body: `The text as its outline: sections that open and close to show what is inside them, with buttons to expand or collapse them all and a minimap to jump to a place.`
	},
	{
		id: 'view-cascading',
		parent: 'stringing',
		title: 'Cascading view',
		terms: ['cascading view', 'explode', 'unexplode', 'exploded'],
		body: `Every section and paragraph is a bubble of the same size, in one grid. The top level is a row; opening a section lays its contents out at right angles to it, so a section in a row opens a column beneath it, and a section in a column opens a row beside it.

**Explode** opens every section at once, zoomed all the way out and showing colours only, so the shape of the whole text can be seen. **Unexplode** goes back.`
	},
	{
		id: 'view-tree',
		parent: 'stringing',
		title: 'Tree view',
		terms: ['tree view'],
		body: `The text's hierarchy drawn as a tree. The [Layout](#help-tree-layout) button in the menu chooses how it is drawn. Click a paragraph to select it; hold Cmd or Ctrl to select several. Sections can be folded and unfolded.`
	},
	{
		id: 'tree-layout',
		parent: 'view-tree',
		title: 'Layout',
		terms: ['layout', 'zoomable icicle', 'cascaded treemap', 'tangled tree', 'indented tree', 'cluster tree'],
		body: `The button under the view button in the tree view, showing the icon of the layout in use. Clicking it lists the layouts to choose from, and choosing one closes the list: a *zoomable icicle*, a *cascaded treemap*, a *tangled tree*, an *indented tree* or a *cluster tree*. Each draws the same hierarchy; the choice is remembered.`
	},
	{
		id: 'view-raw',
		parent: 'stringing',
		title: 'Raw view',
		terms: ['raw view', 'raw'],
		body: `The text as it is stored, colour coded, to read and copy, or in writing mode to type into. It has the linear view's [table of contents](#help-table-of-contents) to its left and the two minimaps to its right: one a tiny copy of the whole source, with the part in view marked, the other a blip for each section (coloured as in every view) and, in a text with no sections, each paragraph. Under the view button in the menu are its two subviews: [md](#help-raw-format), the text as Markdown, and [json](#help-raw-format), its paragraphs as data. The choice is remembered. See [Writing in raw view](#help-raw-writing).`
	},
	{
		id: 'raw-format',
		parent: 'view-raw',
		title: 'Markdown and JSON',
		terms: ['md', 'json', 'markdown view', 'json view'],
		body: `The two buttons under the view button in raw view. **md** (the letters) shows the text as Markdown: its headers marked with \`#\`, its paragraphs separated by blank lines. **json** (the braces) shows the text as a hierarchy: a list of sections and paragraphs. A section has a \`title\` and its \`children\`, which are more sections or paragraphs; a paragraph has its \`text\`. A section whose header level isn't how deep it lies also shows its \`level\`, and a paragraph with a title or description shows them. Ids and front and back matter aren't shown. The md includes front and back matter.`
	},
	{
		id: 'raw-writing',
		parent: 'view-raw',
		title: 'Writing in raw view',
		terms: ['raw writing', 'edit raw', 'type markdown', 'edit json'],
		body: `In writing mode raw view is typed into. What is typed is read back into the text a moment after typing stops, or when the cursor leaves it, and is then in the text like any other edit: it can be undone, and it is saved. If it can't be read (JSON with a missing comma, say, or a header of level 2 whose text doesn't begin with ##) a message says why, and the text stays as it was until it is fixed. A paragraph reworded keeps its id (and a section its front or back matter status), so what is attached to it stays attached. A text's title isn't in the JSON: it is changed in the text's settings.`
	},
	{
		id: 'view-hexadic',
		parent: 'beading-interface',
		title: 'Hexadic view',
		terms: ['hexadic', 'hexadic view'],
		body: `A beadwork of flat-topped hexagons. Each tile has six neighbours, the tiles that share a side with it; tiles that meet only at a corner are not neighbours.`
	},
	{
		id: 'view-triadic',
		parent: 'beading-interface',
		title: 'Triadic view',
		terms: ['triadic', 'triadic view'],
		body: `A beadwork of equilateral triangles, in rows, pointing up and down alternately. Each tile has three neighbours.`
	},
	{
		id: 'view-tetradic',
		parent: 'beading-interface',
		title: 'Tetradic view',
		terms: ['tetradic', 'tetradic view'],
		body: `A beadwork of squares. Each tile has four neighbours.`
	},
	{
		id: 'modes',
		parent: 'superscript',
		title: 'Modes',
		terms: ['mode', 'modes'],
		body: `The mode button in the menu moves between three modes, whichever view is showing, in stringing: [reading](#help-mode-reading), [writing](#help-mode-writing) and [commenting](#help-mode-commenting). Signed out, only reading is open. Writing is not offered for a published text, and commenting is not offered in beading. Each has its [reference submodes](#help-reference).`
	},
	{
		id: 'mode-reading',
		parent: 'modes',
		title: 'Reading mode',
		terms: ['reading mode'],
		body: 'The default. The text can be read but not changed (double-click a paragraph to start writing in it). The menu offers [Revert reading progress](#help-revert-progress).'
	},
	{
		id: 'revert-progress',
		parent: 'mode-reading',
		title: 'Revert reading progress',
		terms: ['revert reading progress', 'reading progress'],
		body: 'The button under the mode button in reading mode, in every view: it clears what you have read of the text, so that you can start again. It is greyed out when there is nothing to clear. In a beadwork in the [fog](#help-fog) it also covers the beads again.'
	},
	{
		id: 'mode-writing',
		parent: 'modes',
		title: 'Writing mode',
		terms: ['writing mode'],
		body: 'Paragraphs and sections can be added, edited, moved and deleted, and the menu gains [Undo and Redo](#help-undo-redo). It needs a text to be open, and a published text can\'t be written in: it can only be repressed.'
	},
	{
		id: 'undo-redo',
		parent: 'mode-writing',
		title: 'Undo and Redo',
		terms: ['undo', 'redo'],
		body: 'The two buttons under the mode button in writing mode. **Undo** takes back the last change to the text, one at a time, and **Redo** puts back what was undone. Each is greyed out when there is nothing to do.'
	},
	{
		id: 'mode-commenting',
		parent: 'modes',
		title: 'Commenting mode',
		terms: ['commenting mode'],
		body: 'Pick paragraphs and write comments on them. The words of the text can\'t be changed while commenting, and a text can\'t be loaded over it. Who may comment on a text is decided by its [commenting](#help-commenting) setting. See also [Picked paragraphs](#help-picked-paragraphs).'
	},
	{
		id: 'reference',
		parent: 'modes',
		title: 'Reference mode',
		terms: ['reference mode', 'reference', 'reference submodes', 'reference submode'],
		body: 'The Ash button (Æ) under the mode button turns Reference mode on and off, and while it is on there is a toggle for each way of looking words up. While reading, [Thesaurus](#help-reference-thesaurus), [Dictionary](#help-reference-dictionary) and [Wikipedia](#help-reference-wikipedia) are on at first and any of them may be on together, and the [rare words](#help-reference-weird) of the text are always underlined; while writing or commenting only one of the three is on at a time, and turning one on turns off the other. They need you to be signed in, and are not offered in beading or rally view.'
	},
	{
		id: 'reference-thesaurus',
		parent: 'reference',
		title: 'Thesaurus',
		terms: ['thesaurus', 'synonyms'],
		body: 'While writing or commenting, click any word to see up to five others like it; while reading, hover a rare word (in a paragraph or comment open for writing, numbered, to put one in its place). While writing or commenting, a short pause in typing a word brings up to five synonyms under it, numbered; press the number\'s key, or click one, to put it in the word\'s place. Left alone while you type: words of fewer than three letters, little words such as *the* and *which*, words in italics, and capitalised words, except at the start of a sentence (so that names are not looked up). The synonyms come from [Datamuse](https://www.datamuse.com/api/), which is sent only the word.'
	},
	{
		id: 'reference-dictionary',
		parent: 'reference',
		title: 'Dictionary',
		terms: ['dictionary', 'definitions'],
		body: 'While reading, hover a rare word to see what it means (with the thesaurus on too, the one card shows both); while writing or commenting, click any word. While writing or commenting, the definition of the word you last completed (with a space or punctuation) shows under it. It looks up only the words the [thesaurus](#help-reference-thesaurus) does while you type; after any other, the last definition stays. The definitions come from [Datamuse](https://www.datamuse.com/api/), which has them from Wiktionary and WordNet and is sent only the word.'
	},
	{
		id: 'reference-wikipedia',
		parent: 'reference',
		title: 'Wikipedia',
		terms: ['wikipedia'],
		body: 'The nouns of the text on view that have an article in English [Wikipedia](https://en.wikipedia.org/) are underlined with dots; hovering one shows the article\'s opening and picture, with a link to the article. Only words usually learned from about age thirteen on are looked up (and two-word terms with one such word); names are always looked up. The ages are Kuperman, Stadthagen-Gonzalez and Brysbaert\'s, from the [age-of-acquisition files](https://osf.io/ch48r) of Green, Kong, Brysbaert and Keogh, CC BY 4.0. More are marked as you scroll. To find them, words and short phrases of the text are sent to [Datamuse](https://www.datamuse.com/api/) (which says what is a noun) and to Wikipedia, without your name.'
	},
	{
		id: 'reference-weird',
		parent: 'reference',
		title: 'Rare words',
		terms: ['rare words', 'weird words', 'word frequency', 'weirdness'],
		body: 'While reading, with Reference mode on, the words of the text on view that are rare in English are always underlined with waves. The vertical slider in the menu, headed by a number like <16,000, sets how rare: only words past that many of the commonest words are underlined (at the top, only words in no list). Hover one to see its place among the commonest words and, if they are on, what the [dictionary](#help-reference-dictionary) and [thesaurus](#help-reference-thesaurus) say of it. Words with a [Wikipedia](#help-reference-wikipedia) article are underlined with dots, even in an early spelling. Names (capitals in mid-sentence) are left out of the rare words, and early spellings are read as the modern word. The ranking is of the 100,000 commonest words in Peter Norvig\'s [Natural Language Corpus Data](https://norvig.com/ngrams/) (counts from the Google Web Trillion Word Corpus), which is held by Exegeezer, so none of the text is sent elsewhere. As the list comes from the web, it holds some strange words that are common there.'
	},
	{
		id: 'picked-paragraphs',
		parent: 'mode-commenting',
		title: 'Picked paragraphs',
		terms: ['picked paragraphs'],
		body: 'Once paragraphs are picked, a bar at the top of the text says how many, with a **Comment** button, which opens the comment to write, and a **×** (Esc does the same) that clears the picks.'
	},
	{
		id: 'text-appearance',
		parent: 'superscript',
		title: 'Text appearance',
		terms: ['text appearance', 'font size', 'line spacing', 'kerning', 'side margins', 'paragraph spacing', 'emphasis'],
		body: `The button under the mode button (in stringing, in every mode and view) that opens how the words are set. Each setting is a button that opens a vertical slider:

- **Font size**
- **Line spacing**
- **Kerning**: the space between letters
- **Side margins**: how much of the page is left empty on each side of the text
- **Paragraph spacing**: the space above and below each paragraph (linear view only)

Under them, the **Aa** button turns on emphasis of each paragraph's first sentence, and the **↺** button goes back to how the text looked when you opened it. These settings are about how a text looks to you; they never change the text. For making the whole text larger, see [Zoom](#help-zoom).`
	},
	{
		id: 'whole-text-menu',
		parent: 'superscript',
		title: 'Whole-text menu',
		terms: ['whole-text menu'],
		body: `The row of buttons after the title and byline above the text. They act on the whole text, and which of them you are offered depends on what you are to it (author, editor or reader) and where it stands. The **info** button, [About this text](#help-about-text), is always there. The others are [Text settings](#help-text-settings), [Fork text](#help-fork-text), [Delete text](#help-delete-text), [Wipe clean](#help-wipe-clean) and [Repress text](#help-repress-text). The tag *recanted* or *burned* beside them says what has been done to a publication.`
	},
	{
		id: 'about-text',
		parent: 'whole-text-menu',
		title: 'About this text',
		terms: ['about this text'],
		body: `Opens a window with the text's details (its head, or metadata). Anyone who may read the text may open it, whatever has become of the text's words, and nothing in it can be changed there.`
	},
	{
		id: 'fork-text',
		parent: 'whole-text-menu',
		title: 'Fork text',
		terms: ['fork text', 'fork'],
		body: `Makes a copy of the text, named *COPYOF--* and its title, and shows the copy in place of the original. The copy keeps the text's licence. It is offered to the authors of a public text, never of a private one.`
	},
	{
		id: 'delete-text',
		parent: 'whole-text-menu',
		title: 'Delete text',
		terms: ['delete text', 'propose deleting'],
		body: 'Deletes the text, after asking. An editor can only propose it, and the authors decide. A published text is never deleted, only [repressed](#help-repressing), and neither is one held as a bead in a beadwork.'
	},
	{
		id: 'wipe-clean',
		parent: 'whole-text-menu',
		title: 'Wipe clean',
		terms: ['wipe clean'],
		body: 'Empties the text of everything in it, but keeps the text itself, with its title and settings. Only an author can, only before the text is published, and not while commenting.'
	},
	{
		id: 'repress-text',
		parent: 'whole-text-menu',
		title: 'Repress text',
		terms: ['repress text'],
		body: 'The crossed-out eye, offered where a text can be [repressed](#help-repressing). It lists what is open to you: to recant, to derecant, to burn, or, for a co-authored text, to renounce your authorship (or to undo that). An editor proposes, and a co-author requests.'
	},
	{
		id: 'text-settings',
		parent: 'superscript',
		title: 'Text settings',
		terms: ['text settings'],
		body: `The Text settings window holds the properties of a whole text, as opposed to those of one paragraph. Authors can change anything that is open to change; editors can only propose the status, the visibility and who it is circulated to, and the authors decide.

A change that other people have a say in waits for them, and the window says so. Once a text is published, nearly all of its properties are fixed: only who may comment, and its tags, can still change.`
	},
	{
		id: 'title',
		parent: 'text-settings',
		title: 'Title',
		terms: ['title'],
		body: 'The name of the text, up to 200 characters. It can\'t be empty. It is fixed once the text is published or sealed.'
	},
	{
		id: 'description',
		parent: 'text-settings',
		title: 'Description',
		terms: ['description'],
		body: 'A few words about what the text is, up to 5,000 characters, shown with it where texts are listed. It is fixed once the text is published or sealed.'
	},
	{
		id: 'authors',
		parent: 'text-settings',
		title: 'Authors',
		terms: ['author', 'authors'],
		body: 'The personae a text is by. A text needs at least one. Authors decide everything about a text that is open to change, and agree to being added as one. They are fixed once the text is published.'
	},
	{
		id: 'editors',
		parent: 'text-settings',
		title: 'Editors',
		terms: ['editor', 'editors'],
		body: 'Personae who work on the text with its authors without being its authors. Editors can edit the words and *propose* a status, a visibility and a circulation; the authors decide. Someone must agree to be added as an editor.'
	},
	{
		id: 'production-status',
		parent: 'text-settings',
		title: 'Production status',
		terms: ['production status', 'status', 'draft', 'scribble', 'under review'],
		body: `How far along a text is. New texts are **drafts**. A draft that is circulated becomes a **manuscript**. Other statuses an author can choose are **scribble**, **under review**, [sealed](#help-sealed) and [published](#help-published).

A private text can't be published. Two more statuses, **recanted** and **burned**, are never chosen from a list: they come from [repressing](#help-repressing) a publication.`
	},
	{
		id: 'manuscript',
		parent: 'text-settings',
		title: 'Manuscript',
		terms: ['manuscript'],
		body: 'A draft that has been circulated: shared with chosen users and groups. Circulating is something done to a private text; see [Circulate to](#help-circulate-to).'
	},
	{
		id: 'sealed',
		parent: 'text-settings',
		title: 'Sealed',
		terms: ['sealed', 'seal'],
		body: `Sealing sets a time at which a text is published all by itself. It can't be undone: nobody can edit a sealed text, unseal it, or change its time, and its distillates are sealed with it. Until that time it can still be deleted. At its time it is made public and published, and can then never be deleted, only repressed.`
	},
	{
		id: 'publication-time',
		parent: 'text-settings',
		title: 'Publication time',
		terms: ['publication time'],
		body: 'Asked for when a text is sealed: the time, still to come, at which it is published. Once the text is sealed this time can\'t be changed.'
	},
	{
		id: 'published',
		parent: 'text-settings',
		title: 'Published',
		terms: ['published', 'publish', 'publication'],
		body: `A published, public text is a *publication*. It can't be altered; it is never deleted, and can only be [repressed](#help-repressing). Only a public text can be published, but making a text public doesn't publish it.

Publishing asks what becomes of the text's distillates.`
	},
	{
		id: 'repressing',
		parent: 'text-settings',
		title: 'Repressing: recant and burn',
		terms: ['recant', 'recanted', 'burn', 'burned', 'repress'],
		body: `A publication can be repressed, in two ways: **recanted** or **burned**. Burning destroys the content of the single text it is done to, and no other. A text held as a bead in anybody's beadwork can't be deleted; it can be recanted or burned instead.`
	},
	{
		id: 'visibility',
		parent: 'text-settings',
		title: 'Visibility',
		terms: ['visibility', 'private', 'public'],
		body: `Who can see a text. **Private** texts are seen only by their authors, editors, and those the text is circulated to. **Public** texts are seen by anyone.

Making a text private takes a published text back to draft (or manuscript, if it was ever circulated), unless it is sealed.`
	},
	{
		id: 'circulate-to',
		parent: 'text-settings',
		title: 'Circulate to',
		terms: ['circulate', 'circulate to', 'circulation', 'circulated'],
		body: `For a private text: the users and groups it is shared with. Each one gets a privilege, either **read** or **comment**. Neither lets them edit the text. Groups are made on your profile, under Circulation.`
	},
	{
		id: 'commenting',
		parent: 'text-settings',
		title: 'Commenting',
		terms: ['commenting', 'comment policy'],
		body: `Who may comment on a text, from most to least restrictive. Each level includes the ones before it:

- **Authors only**
- **Authors and by invitation**
- **Authors, by invitation, and by request**: anyone who asks and is approved
- **Anyone**

Users a text was circulated to with the comment privilege count as invited. Editors count with the authors. This is one of the few settings that can still be changed after publication.`
	},
	{
		id: 'commentary',
		parent: 'text-settings',
		title: 'Commentary',
		terms: ['commentary', 'commentaries'],
		body: 'A text made of comments on another text. It follows the text it is on. In its settings you can mark every comment public or private: public ones are published when the text they are on is. A public comment on a published text enters public memory and can then never be changed, hidden or deleted.'
	},
	{
		id: 'distillate',
		parent: 'text-settings',
		title: 'Distillates',
		terms: ['distillate', 'distillates'],
		body: 'Short versions of a paragraph or section, kept with it. When a text is published, you are asked whether its distillates are published too. A sealed text\'s distillates are sealed with it and are all published with it.'
	},
	{
		id: 'fog',
		parent: 'beads',
		title: 'Fog',
		terms: ['fog', 'heavy fog', 'foggy'],
		body: `Foggy visibility is a setting an author may apply to any beadwork. Beads in the fog are shrouded: seen as nothing at all, along with any linkage to them, and they can't be visited.

- **None**: no fog.
- **Fog**: only the beads marked as [initial tiles](#help-initial-tiles) are seen at first. Once a reader has read a bead, the beads next to it (sharing a side) are unshrouded.
- **Heavy fog**: like fog, but a read bead unshrouds only the neighbours it has a linkage with.

Which beads a reader sees is worked out from the beads they have read, and it isn't stored. A beadwork's authors and editors see every bead. A reader can start again with [Revert reading progress](#help-revert-progress) in the menu.`
	},
	{
		id: 'initial-tiles',
		parent: 'beads',
		title: 'Initial tiles',
		terms: ['initial tiles', 'initial beads'],
		body: 'The beads seen through the [fog](#help-fog) before anything has been read. Choosing fog asks for them, and a beadwork in the fog needs at least one.'
	},
	{
		id: 'beads',
		parent: 'superscript',
		title: 'Beads and linkages',
		terms: ['bead', 'beads', 'linkage', 'linkages', 'beadwork'],
		body: 'A beadwork is a board of tiles, each holding a bead: a text or a paragraph. Linkages join beads that belong together. A reader\'s visits to beads are what *reading progress* counts.'
	}
];

/**
 * The keyword index, an appendix: every term that links to a section (see `terms`), in alphabetical order, each a link to the
 * section it opens. It is made from the sections' terms, so it can't fall behind them. Each letter is a section of its own, inside
 * the appendix, so that it is in the contents.
 */
SECTIONS.push({
	id: 'keyword-index',
	parent: null,
	title: 'Appendix: Keyword index',
	terms: [],
	body: `Every keyword that the Help explains, in alphabetical order by letter, each linking to its section. Where the keyword is not the section's name, the name follows it in brackets.`
});
{
	/** @type {Map<string, { term: string, section: DocSection }[]>} */
	const byLetter = new Map();
	const entries = SECTIONS.flatMap((section) => section.terms.map((term) => ({ term, section })));
	entries.sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }));
	for (const e of entries) {
		const letter = e.term[0].toUpperCase();
		byLetter.set(letter, [...(byLetter.get(letter) ?? []), e]);
	}
	for (const [letter, list] of byLetter) {
		SECTIONS.push({
			id: `keyword-index-${letter.toLowerCase()}`,
			parent: 'keyword-index',
			title: letter,
			terms: [],
			body: list.map(({ term, section }) => `- [${term}${term.toLowerCase() === section.title.toLowerCase() ? '' : ` (${section.title})`}](#help-${section.id})`).join('\n')
		});
	}
}

/**
 * The sections in the order of the contents (each followed by its children), each with how deep it is and the titles of the
 * sections it is inside.
 * @type {(DocSection & { depth: number, path: string[] })[]}
 */
export const TREE = [];
{
	/** @param {string | null} parent @param {number} depth @param {string[]} path */
	const walk = (parent, depth, path) => {
		for (const sec of SECTIONS.filter((x) => x.parent === parent)) {
			TREE.push({ ...sec, depth, path });
			walk(sec.id, depth + 1, [...path, sec.title]);
		}
	};
	walk(null, 0, []);
}

/** the sections by id */
export const SECTION_BY_ID = new Map(SECTIONS.map((s) => [s.id, s]));

/** every term, lower case, with the section it opens */
const TERM_TO_SECTION = new Map(SECTIONS.flatMap((s) => s.terms.map((t) => /** @type {[string, string]} */ ([t.toLowerCase(), s.id]))));

/** every term in a text, the longest first so "heavy fog" wins over "fog" */
const TERM_PATTERN = new RegExp(
	`(?<![\\p{L}\\p{N}])(${[...TERM_TO_SECTION.keys()].sort((a, b) => b.length - a.length).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}\\p{N}])`,
	'giu'
);

/**
 * Cut a sentence (a tooltip) into plain pieces and the keywords in it that the documentation explains. A keyword is linked
 * only its first time in the sentence.
 *
 * @param {string} text
 * @returns {{ text: string, section?: string }[]}
 */
export function termSegments(text) {
	/** @type {{ text: string, section?: string }[]} */
	const out = [];
	const seen = new Set();
	let from = 0;
	for (const m of text.matchAll(TERM_PATTERN)) {
		const section = TERM_TO_SECTION.get(m[1].toLowerCase());
		if (!section || seen.has(section)) continue;
		seen.add(section);
		if (m.index > from) out.push({ text: text.slice(from, m.index) });
		out.push({ text: m[1], section });
		from = m.index + m[1].length;
	}
	if (from < text.length) out.push({ text: text.slice(from) });
	return out;
}
