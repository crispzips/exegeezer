/**
 * Where else to find open-access texts, and how each place wants to be used.
 *
 * `OPEN_SOURCES` are the places that invite programmatic access (a public API, and no rule
 * against automated clients); exegeezer searches and imports from them directly.
 *
 * `HUMAN_SOURCES` are places that ask for human visitors, require a key or a login, offer only
 * metadata, or publish no API. exegeezer never fetches from them: it lists them, and links to
 * each one's own instructions, so a person can fetch a text there and upload the file instead.
 * Verified 2026-11-22 (the role-playing game sources 2026-12-03); check each place's own pages for current terms.
 */

/** @typedef {{ label: string, url: string }} Policy where a source says how its texts may be used: its terms, copyright page or licence */
/** @typedef {{ id: string, name: string, nickname?: string, fullName?: string, size?: number, kind: string, description: string, brief: string, searchHint: string, homepage: string, docs: string, policy?: Policy, policyNote?: string, needsContact?: boolean, structured?: boolean, byLanguage?: boolean, years?: [number, number | null] }} OpenSource */
/* `brief`: a short form of `description`, shown instead of it when several sources are chosen at once (the full description is for a single source) */
/* `nickname`: what the page calls a source instead of `name`, with the full name (`fullName`, or else `name`) in its tooltip. `name` itself is kept in imported texts' details, so renaming it loses that link */
/* `size`: how much there is to search, as counted on 2026-12-16; a snapshot, not kept up to date. The unit is each source's own (books, texts, files, pages, articles, documentation sets; eCFR's is its titles, Markdown docs' its listed sites) */
/* `years`: an estimate of the years its texts were written or printed, first and last (negative before the common era; null for the present) */
/* `byLanguage`: results can be narrowed to one language (the search takes `language`, and `/languages` lists them) */
/* `policy`: shown with the source and with each of its search results, so users know what they may do with a text; `policyNote`: said instead, where a source publishes none */
/* `structured`: the text is imported with real headings (chapters, sections), not just a title and plain paragraphs */
/** @typedef {{ id: string, name: string, kind: string, description: string, why: string, homepage: string, policy?: Policy, instructions: { label: string, url: string }[] }} HumanSource */

/** @type {OpenSource[]} */
export const OPEN_SOURCES = [
	{
		id: 'internet-archive',
		size: 36_700_000,
		years: [1500, null],
		name: 'Internet Archive',
		kind: 'Books and documents',
		description:
			'Millions of scanned books, pamphlets and periodicals. Only openly downloadable items are offered (lending-library scans are left out). Text is machine-scanned, so expect some errors.',
		brief: 'Millions of scanned books; only openly downloadable ones, with machine-scan errors.',
		searchHint: 'Title or author',
		homepage: 'https://archive.org/',
		policy: { label: 'Terms of use', url: 'https://archive.org/about/terms.php' },
		docs: 'https://archive.org/developers/'
	},
	{
		id: 'wikisource',
		size: 1_145_462,
		years: [-400, 1950],
		name: 'Wikisource',
		kind: 'Literature, poems, speeches, documents',
		description:
			'Volunteer-proofread public-domain texts (English edition). A work made of many chapter pages is imported whole, chapter by chapter.',
		brief: 'Proofread public-domain texts; multi-page works imported whole.',
		searchHint: 'Title of a work',
		homepage: 'https://en.wikisource.org/',
		policy: {
			label: 'Copyright policy',
			url: 'https://en.wikisource.org/wiki/Wikisource:Copyright_policy'
		},
		docs: 'https://www.mediawiki.org/wiki/API:Etiquette',
		structured: true,
		needsContact: true // Wikimedia throttles automated clients that give no contact in their User-Agent
	},
	{
		id: 'poetrydb',
		size: 3_065,
		years: [1500, 1930],
		name: 'PoetryDB',
		kind: 'Poetry',
		description: 'A free database of a few thousand English poems by classic poets.',
		brief: 'A few thousand English poems by classic poets.',
		searchHint: 'Poem title or poet',
		homepage: 'https://poetrydb.org/',
		policyNote: 'PoetryDB publishes no usage policy.',
		docs: 'https://github.com/thundercomb/poetrydb#readme'
	},
	{
		id: 'wikibooks',
		size: 99_307,
		years: [2003, null],
		name: 'Wikibooks',
		kind: 'Open textbooks and manuals',
		description:
			'Free, collaboratively written textbooks (English edition). A book is imported whole, chapter by chapter, up to 100 chapters.',
		brief: 'Free collaborative textbooks, imported whole (up to 100 chapters).',
		searchHint: 'Title of a book or subject',
		homepage: 'https://en.wikibooks.org/',
		policy: { label: 'Copyrights', url: 'https://en.wikibooks.org/wiki/Wikibooks:Copyrights' },
		docs: 'https://www.mediawiki.org/wiki/API:Etiquette',
		structured: true,
		needsContact: true // same Wikimedia rule as Wikisource
	},
	{
		id: 'federal-register',
		size: 1_015_019,
		years: [1994, null],
		name: 'Federal Register',
		kind: 'US rules, notices and presidential documents',
		description:
			'The daily journal of the US government: proposed and final rules, agency notices, executive orders. Government works are in the public domain.',
		brief: 'The US government’s daily journal: rules, notices, executive orders.',
		searchHint: 'Topic, agency or title',
		homepage: 'https://www.federalregister.gov/',
		policy: {
			label: 'About this site (copyright)',
			url: 'https://www.federalregister.gov/reader-aids/government-policy-and-ofr-procedures/about-this-site'
		},
		docs: 'https://www.federalregister.gov/developers/documentation/api/v1',
		structured: true
	},
	{
		id: 'ecfr',
		size: 50,
		years: [2017, null],
		name: 'eCFR',
		kind: 'US federal regulations (Code of Federal Regulations)',
		description:
			'The current text of US federal regulations, section by section. Tick several sections to string them together in order. An unofficial, continuously updated edition.',
		brief: 'Current US federal regulations by section; tick several to string them together.',
		searchHint: 'Words in a regulation',
		homepage: 'https://www.ecfr.gov/',
		policy: {
			label: 'Legal status',
			url: 'https://www.ecfr.gov/reader-aids/understanding-the-ecfr/what-is-the-ecfr'
		},
		docs: 'https://www.ecfr.gov/developers/documentation/api/v1',
		structured: true
	},
	{
		id: 'pubmed',
		size: 8_452_889,
		years: [1990, null],
		name: 'PubMed',
		kind: 'Open-access medical and life-science articles',
		description:
			'Full-text research articles from PubMed Central’s open-access subset (PubMed itself holds only abstracts, which are not included). Each keeps its own license, shown in the imported details, and some forbid commercial reuse.',
		brief: 'Open-access full-text research articles; each keeps its own licence.',
		searchHint: 'Topic, title or author',
		homepage: 'https://pmc.ncbi.nlm.nih.gov/',
		policy: { label: 'Copyright notice', url: 'https://pmc.ncbi.nlm.nih.gov/about/copyright/' },
		docs: 'https://www.ncbi.nlm.nih.gov/books/NBK25497/',
		structured: true
	},
	{
		id: 'devdocs',
		size: 870,
		years: [2010, null],
		name: 'DevDocs',
		kind: 'Programming documentation',
		description:
			'The documentation of a few hundred languages, libraries and tools in one place (JavaScript, Python, Svelte, CSS, Node and more). Search a name for its whole documentation or a section of it, or a name and a topic (like "react hooks") for single pages. Code stays as code. Each project’s own license applies.',
		brief: 'Documentation for a few hundred languages, libraries and tools.',
		searchHint: 'A language or library, then optionally a topic',
		homepage: 'https://devdocs.io/',
		policy: {
			label: 'Each documentation set’s licence',
			url: 'https://github.com/freeCodeCamp/devdocs/blob/main/COPYRIGHT'
		},
		docs: 'https://github.com/freeCodeCamp/devdocs#readme',
		structured: true
	},
	{
		id: 'markdown-docs',
		size: 11,
		years: [2010, null],
		name: 'Markdown docs',
		kind: 'Programming documentation, as the sites publish it',
		description:
			'Documentation sites that publish their docs as plain Markdown: a guide listing the pages (at /llms.txt on the site) and sometimes everything in one file. Search a site’s name (Svelte, Stripe, Vite…) or its address (svelte.dev). Only sites that have published a guide work.',
		brief: 'Documentation sites published as plain Markdown; search a site name or address.',
		searchHint: 'A documentation site’s name or address',
		homepage: 'https://llmstxt.org/',
		policyNote: 'Each documentation site’s own terms apply.',
		docs: 'https://llmstxt.org/',
		structured: true
	},
	{
		id: 'cairn',
		size: 194,
		years: [2021, null],
		name: 'Cairn',
		kind: 'Tabletop role-playing game: adventures, setting and rules',
		description:
			'An open fantasy role-playing game by Yochai Gal: its adventures (the Cairn Adventure Series), the Warden’s Guide of setting seeds, dungeons, factions and monsters, and the rules. All CC BY-SA 4.0, so a text they go into takes that licence. Search “cairn” for everything.',
		brief: 'The open fantasy role-playing game Cairn: adventures, setting and rules (CC BY-SA 4.0).',
		searchHint: 'A page, like “dungeon seeds”, or “cairn” for all',
		homepage: 'https://cairnrpg.com/',
		policy: {
			label: 'Licensing FAQ',
			url: 'https://cairnrpg.com/third-party/third-party-content/'
		},
		docs: 'https://github.com/yochaigal/cairn',
		structured: true
	},
	{
		id: 'datasworn',
		size: 106,
		years: [2022, null],
		name: 'Ironsworn (Datasworn)',
		nickname: 'Ironsword',
		kind: 'Tabletop role-playing game: settings, oracles and moves',
		description:
			'Shawn Tomkin’s Ironsworn, Delve, Starforged and Sundered Isles, one collection at a time: atlases, truths, folk, delve sites, oracle tables, moves. Each part keeps its own licence: the rules and oracles are mostly CC BY 4.0, Ironsworn’s setting and most of Sundered Isles CC BY-NC-SA 4.0 (shown with each result).',
		brief: 'Ironsworn, Delve, Starforged and Sundered Isles; each part has its own licence.',
		searchHint: 'A collection, like “truths” or “ironlands”',
		homepage: 'https://ironswornrpg.com/',
		policy: { label: 'Ironsworn licensing', url: 'https://tomkinpress.com/pages/licensing' },
		docs: 'https://github.com/rsek/datasworn',
		structured: true
	},
	{
		id: 'perseus',
		size: 3_860,
		years: [-800, 600],
		name: 'Perseus Digital Library',
		nickname: 'Perseus',
		kind: 'Greek and Latin classics, with translations',
		description:
			'Over 3,800 classical texts, mostly Greek and Latin editions and English translations, from the Perseus Digital Library and Open Greek and Latin, found by author, title or language. A text is imported whole, with a section level for each book or section, and keeps its CTS URN.',
		brief: 'Over 3,800 Greek and Latin classics, with English translations.',
		searchHint: 'Author or title, like “Plato apology”',
		homepage: 'https://scaife.perseus.org/',
		policy: {
			label: 'Texts’ licence (CC BY-SA 4.0 unless a text says otherwise)',
			url: 'https://github.com/PerseusDL/canonical-greekLit'
		},
		docs: 'https://cite-architecture.github.io/ctsurn_spec/',
		structured: true,
		byLanguage: true
	},
	{
		id: 'openiti',
		size: 14_107,
		years: [600, 1900],
		name: 'OpenITI',
		kind: 'Arabic and Persian texts, mostly premodern',
		description:
			'The Open Islamicate Texts Initiative corpus: some 14,000 versions of about 9,000 books by 3,600 authors, from the 1st to the 15th century of the Islamic calendar (history, law, hadith, poetry, theology, science), from open digital libraries. Search an author or title in Arabic script or transliteration, like “Ibn Khaldun” or “ابن خلدون”. A text is imported whole, with the sections its file marks (many have none, only paragraphs); about 1,400 are fully annotated and some are uncorrected OCR (shown with each result). Licensed CC BY-NC-SA 4.0: not for commercial use.',
		brief: 'About 14,000 premodern Arabic and Persian texts (Islamic centuries 1–15).',
		searchHint: 'Author or title, in Arabic script or transliteration',
		homepage: 'https://kitab-project.org/docs/openITI',
		policy: {
			label: 'Licence (CC BY-NC-SA 4.0) and how to cite',
			url: 'https://kitab-project.org/docs/openITI'
		},
		docs: 'https://github.com/OpenITI/RELEASE',
		structured: true,
		byLanguage: true
	},
	{
		id: 'suttacentral',
		size: 13_713,
		years: [-500, 600],
		name: 'SuttaCentral',
		kind: 'Early Buddhist texts (suttas, vinaya), in many languages',
		description:
			'SuttaCentral’s translations of the early Buddhist discourses and monastic rules, mostly from Pāli (also Chinese): about 14,000 translations in over thirty languages, chiefly by Bhikkhu Sujato (English), with the Dīgha, Majjhima, Saṁyutta and Aṅguttara Nikāyas, the Dhammapada, Sutta Nipāta and many more. Search a number like “mn 1” or “sn 12.2”, a title like “mindfulness”, or a translator. A text (one discourse, or a range of verses) is imported whole, with its headings. Translations are dedicated to the public domain (CC0). The Pāli and Chinese originals are not included yet.',
		brief: 'Early Buddhist discourses and monastic rules, in over thirty languages.',
		searchHint: 'A number like “mn 1”, or a title, collection or translator',
		homepage: 'https://suttacentral.net/',
		policy: {
			label: 'Licence (CC0, public domain)',
			url: 'https://github.com/suttacentral/bilara-data/blob/published/LICENSE.md'
		},
		docs: 'https://github.com/suttacentral/bilara-data',
		structured: true,
		byLanguage: true
	},
	{
		id: 'kanripo',
		size: 10_000,
		years: [-1000, 1912],
		name: 'Kanripo',
		kind: 'Chinese texts in the original: classics, histories, philosophy, literature, the Daoist and Buddhist canons',
		description:
			'The Kanseki Repository (漢籍リポジトリ): about 10,000 Chinese texts in the original, from the Five Classics and the standard histories to the Daoist canon (Laozi, Zhuangzi) and the Buddhist canon (Taishō and others), one repository for each. Search a title or author in Chinese (老子, 莊子), a dynasty, or a category in English (“Daoist”, “medicine”, “Chan”), or an id like KR5c0057. A text is imported whole, chapter by chapter, with its headings; page marks and editors’ comments are left out. Kanripo states CC BY-SA 4.0 (credit Kanripo, share alike), but the Buddhist texts taken from CBETA are non-commercial only (CC BY-NC-SA 4.0) and are marked as such. About 70 vast compendia (encyclopedias, gazetteers, sūtra collections) are too large to import whole; for nine of the great encyclopedias (御定佩文韻府, 太平御覽, 册府元龜, 玉海 and five more) search a Chinese word (雨, 太子) to import one passage, headed by that word.',
		brief: 'About 10,000 Chinese texts in the original, from the classics to the Daoist and Buddhist canons.',
		searchHint: 'A title or author in Chinese (老子), a category (Daoist), or an id (KR5c0057)',
		homepage: 'https://www.kanripo.org/',
		policy: {
			label: 'Licences (Kanripo CC BY-SA 4.0; CBETA texts CC BY-NC-SA 4.0)',
			url: 'https://cbeta.org/en/copyright'
		},
		docs: 'https://github.com/kanripo/KR-Catalog',
		structured: true
	},
	{
		id: 'gretil',
		size: 802,
		years: [-1500, 1900],
		name: 'GRETIL',
		kind: 'Sanskrit texts in transliteration: Vedas, epics, Purāṇas, kāvya, śāstra, philosophy',
		description:
			'The Göttingen Register of Electronic Texts in Indian Languages: about 800 Sanskrit texts in IAST transliteration (a few in Tibetan and Tamil), among them the Ṛgveda, the Upaniṣads, the Rāmāyaṇa, the Manusmṛti, the Bhagavadgītā with commentaries, Kālidāsa, Śaṅkara, Nāgārjuna and Abhinavagupta. Search a title or author without diacritics (“manu”, “kalidasa”, “upanisad”), a category (“Vedanta”, “Purana”, “Kavya”) or the person who input the text. A text is imported whole, with its headings; verses are one paragraph each, lines joined with “ / ”; page marks, notes and variant readings are left out. Non-commercial only (CC BY-NC-SA 4.0), and a few files carry further notices, which are kept with the text. Not included: the texts GRETIL has only as old HTML (the Mahābhārata is in SARIT instead).',
		brief: 'About 800 Sanskrit texts in IAST transliteration: Vedas, epics, Purāṇas, philosophy.',
		searchHint: 'A title or author without diacritics (manu, kalidasa), or a category (Vedanta, Purana)',
		homepage: 'https://gretil.sub.uni-goettingen.de/gretil.html',
		policy: {
			label: 'Licence (CC BY-NC-SA 4.0, non-commercial)',
			url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/'
		},
		docs: 'https://github.com/ambuda-org/gretil',
		structured: true
	},
	{
		id: 'sarit',
		size: 100,
		years: [-1500, 1700],
		name: 'SARIT',
		kind: 'Sanskrit texts as TEI: the Mahābhārata, Purāṇas, śāstra, Nyāya and Buddhist philosophy, Āyurveda',
		description:
			'Search and Retrieval of Indic Texts: about 85 Sanskrit texts prepared as TEI editions, among them the Mahābhārata (the Southern recension, in Devanagari, imported one parvan at a time), the Brahmapurāṇa and Skandapurāṇa, the Manusmṛti and Nāradasmṛti, the Arthaśāstra, the Carakasaṃhitā, Suśrutasaṃhitā and Aṣṭāṅgahṛdayasaṃhitā, and the Nyāya and Buddhist epistemology texts of Dharmakīrti, Śāntarakṣita, Jitāri and others. Some are in IAST transliteration, many in Devanagari. Search a title, author or the person who prepared the text, without diacritics (“mahabharata”, “manu”, “dharmakirti”). A text is imported whole, with its headings; verses are one paragraph each, lines joined with “ / ”; page marks, notes and variant readings are left out. Almost all files are CC BY-SA 3.0 or 4.0, which allows commercial use; a few state no licence, and say so in their rights note.',
		brief: 'About 85 Sanskrit TEI texts, mostly CC BY-SA: the Mahābhārata, Purāṇas, śāstra.',
		searchHint: 'A title or author without diacritics (mahabharata, manu, dharmakirti)',
		homepage: 'https://sarit.indology.info/',
		policy: {
			label: 'Licence (mostly CC BY-SA 3.0 or 4.0)',
			url: 'https://creativecommons.org/licenses/by-sa/4.0/'
		},
		docs: 'https://github.com/sarit/SARIT-corpus',
		structured: true
	},
	{
		id: 'gutenberg',
		size: 78_518,
		years: [-700, 1930],
		name: 'Project Gutenberg',
		kind: 'Literature and non-fiction',
		description:
			'About 78,000 public-domain books, most in English, the best-known source of its kind. Search a title or author, or a Gutenberg number. Gutenberg bars automated clients from its website, so the search runs over its downloadable catalog and a book is read as plain text from one of Gutenberg’s listed mirrors, only when you import it. The licence header and footer are left out; chapter and part headings are recognised by their wording. Public domain in the USA, which may not be so elsewhere.',
		brief: 'About 78,000 public-domain books, mostly English; search a title, author or number.',
		searchHint: 'A title or author (austen, pride prejudice), or a Gutenberg number',
		homepage: 'https://www.gutenberg.org/',
		policy: { label: 'Permissions and terms of use', url: 'https://www.gutenberg.org/policy/permission.html' },
		docs: 'https://www.gutenberg.org/policy/robot_access.html',
		byLanguage: true
	},
	{
		id: 'standard-ebooks',
		size: 1_552,
		years: [-700, 1930],
		name: 'Standard Ebooks',
		kind: 'Carefully edited classics',
		description:
			'About 1,500 public-domain books, typeset and proofread to a high standard, most in English. Search a title or author. Standard Ebooks asks automated clients to stay away from its book pages and downloads, so the search runs over a catalogue of its public list of ebooks and a book is read from the project’s own repository on GitHub, only when you import it. Chapters keep their headings; footnote markers show as [1] with the notes at the end. Public domain in the USA, which may not be so elsewhere; the project’s own work is CC0.',
		brief: 'About 1,500 carefully edited and proofread public-domain books.',
		searchHint: 'A title or author (austen, moby dick)',
		homepage: 'https://standardebooks.org/',
		policy: { label: 'Robots rules', url: 'https://standardebooks.org/robots.txt' },
		docs: 'https://github.com/standardebooks'
	},
	{
		id: 'eebo',
		size: 61_315,
		years: [1473, 1800],
		name: 'EEBO-TCP',
		nickname: 'EEBO',
		fullName: 'Early English Books Online (Text Creation Partnership)',
		kind: 'Books printed in England or in English, 1473 to 1800',
		description:
			'The Text Creation Partnership’s transcriptions: about 54,000 early English books, pamphlets and broadsides printed between 1473 and 1700 (Early English Books Online), about 5,000 early American ones to 1800 (Evans, ids N…) and about 2,500 eighteenth-century ones (ECCO, ids K…), most in English. Search words from a title, author or subject (modern spelling finds the old: “wives” finds “VViues”), or an STC, Evans, ProQuest or TCP number. The search runs over a catalogue built from the Partnership’s own index, and a book is read from its repository on GitHub, only when you import it. Spelling is left as printed; letters that could not be read show as •; notes, mostly from the margins, are gathered at the end. The transcriptions are CC0, public domain; the page images are ProQuest’s and are not fetched.',
		brief: 'About 61,000 early English, American and eighteenth-century books (1473–1800) in their original spelling; CC0.',
		searchHint: 'A title, author or subject (religio medici, witchcraft), or an STC number',
		homepage: 'https://textcreationpartnership.org/',
		policy: { label: 'Terms (CC0, public domain)', url: 'https://www.textpartnership.net/pages/faq.html' },
		docs: 'https://github.com/textcreationpartnership/Texts',
		structured: true
	},
	{
		id: 'dracor',
		size: 4_972,
		years: [-450, 1950],
		name: 'DraCor',
		fullName: 'DraCor, the Drama Corpora Project',
		kind: 'Plays in TEI, from antiquity to the twentieth century, in some twenty languages',
		description:
			'The Drama Corpora Project: about 5,000 plays in 25 corpora (French, German, English, Dutch, Russian, Spanish, Italian, Greek, Roman, Shakespeare, Ibsen and more), encoded in TEI. Search a title, author or corpus, or a play’s address (ger/lessing-nathan-der-weise). The search runs over a catalogue of DraCor’s own list of plays, and a play is read whole from DraCor’s public API, only when you import it. Acts and scenes become headings; the cast list is a section of its own; each speech is one paragraph, the speaker in bold, the lines of verse parted by “ / ”; stage directions are in italics. Notes are left out. Licences differ by corpus and by play (many are CC0; the French corpus is CC BY-NC-SA, the Shakespeare corpus CC BY-NC, the Greek and Roman ones share-alike; some state none), and each import carries the licence its own file gives.',
		brief: 'About 5,000 plays in some twenty languages, in TEI; licences differ by corpus.',
		searchHint: 'A title or author (nathan der weise, moliere), or a play’s address',
		homepage: 'https://dracor.org/',
		policy: { label: 'Licences differ by corpus and play (robots.txt allows all)', url: 'https://dracor.org/robots.txt' },
		docs: 'https://dracor.org/api/v1/openapi.yaml',
		structured: true,
		byLanguage: true
	},
	{
		id: 'hathitrust',
		size: 5_948_376,
		years: [1500, 1930],
		name: 'HathiTrust Digital Library',
		nickname: 'HathiTrust',
		kind: 'Scanned library books',
		description:
			'About seven million public-domain volumes scanned from the shelves of research libraries, in many languages. Search a title or author, or a HathiTrust id like “uc1.b3090”. The search runs over a catalogue built from HathiTrust’s own Hathifiles, public domain everywhere only (volumes public domain in the United States alone are left out); one result is one volume, with its volume number where it has one. Each result links to its page on HathiTrust to read there. Importing the text is not possible yet: HathiTrust retired its Data API in 2024.',
		brief: 'About seven million public-domain library volumes; search, then read on HathiTrust.',
		searchHint: 'A title or author (austen, critique of pure reason), or an id',
		homepage: 'https://www.hathitrust.org/',
		policy: { label: 'Copyright and access', url: 'https://www.hathitrust.org/copyright' },
		docs: 'https://www.hathitrust.org/hathifiles',
		byLanguage: true
	},
	{
		id: 'zenodo',
		size: 1_087_075,
		years: [2000, null],
		name: 'Zenodo',
		kind: 'Research deposits: editions, corpora, transcriptions, papers',
		description:
			'The open repository of CERN and OpenAIRE, where researchers deposit editions, transcriptions, corpora, papers and data. Only openly accessible records that have a readable file are offered: plain text, Markdown or HTML, else a PDF with a text layer (a scanned PDF cannot be read, and a very large one is not offered). The file is read whole (a record with several offers one: Markdown or plain text first, then HTML, then PDF, the largest of a kind). A PDF’s text is reconstructed from the page, so its paragraphs and headings may be imperfect. Search a title, an author or a record number: the search runs over a catalogue of Zenodo’s records kept on this server (datasets, software, images and models are left out), so it answers at once; where the catalogue has not been loaded it asks Zenodo itself, which is slow. Each deposit’s author chooses its licence, which is shown with it and kept with the text.',
		brief: 'Researchers’ open deposits that have a plain-text, Markdown, HTML or text-layer PDF file; the licence varies.',
		searchHint: 'A title, author or record number',
		homepage: 'https://zenodo.org/',
		policy: { label: 'Terms of use', url: 'https://about.zenodo.org/terms/' },
		docs: 'https://developers.zenodo.org/'
	},
	{
		id: 'arxiv',
		size: 3_302_208,
		years: [1991, null],
		name: 'arXiv',
		kind: 'Preprints in physics, mathematics, computer science and more',
		description:
			'Cornell’s open archive of research preprints in physics, mathematics, computer science, quantitative biology, statistics, finance and economics. A paper is read whole: from arXiv’s HTML edition where it has one (so sections and formulas are kept, formulas as TeX), else from the PDF’s text layer (a scan cannot be read, and its paragraphs and headings may be imperfect). Figures, tables and the reference list are left out. Search a title, an author or a subject. Each paper’s author chooses its licence, which is shown with it and kept with the text.',
		brief: 'Open research preprints in the physical and computing sciences; each keeps its own licence.',
		searchHint: 'A title, author or subject',
		homepage: 'https://arxiv.org/',
		policy: { label: 'Terms of use', url: 'https://info.arxiv.org/help/api/tou.html' },
		docs: 'https://info.arxiv.org/help/api/user-manual.html',
		structured: true
	},
	{
		id: 'wellcome',
		size: 204_960,
		years: [1500, 1950],
		name: 'Wellcome Collection',
		nickname: 'Wellcome',
		kind: 'Digitised books of medicine and health history',
		description:
			'The London library and museum of the history of medicine and health. Its digitised books are searched through the catalogue, and only those that are open online under a free licence (Public Domain Mark, CC0 or CC BY) are offered. A book is read whole from the text Wellcome has machine-read from its page images: paragraphs and headings are worked out from where each line sits on its page (so some are wrong), and misreadings are common, especially in old type. Illustrations are left out. Search a title, an author or a subject.',
		brief: 'Old and modern books on medicine and health, with machine-read text; free of known copyright or CC BY.',
		searchHint: 'A title, author or subject',
		homepage: 'https://wellcomecollection.org/',
		policy: { label: 'Terms of use', url: 'https://wellcomecollection.org/about-us/terms-of-use' },
		docs: 'https://developers.wellcomecollection.org/'
	}
];

/** @type {HumanSource[]} */
export const HUMAN_SOURCES = [
	{
		id: 'dpla',
		name: 'Digital Public Library of America',
		kind: 'Aggregated library and archive items',
		description: 'A search across thousands of American libraries and archives.',
		why: 'Its API returns catalogue records (metadata) and links, not texts, and needs a personal API key.',
		homepage: 'https://dp.la/',
		instructions: [{ label: 'Developer information', url: 'https://pro.dp.la/developers' }]
	},
	{
		id: 'sacred-texts',
		name: 'Internet Sacred Text Archive',
		kind: 'Religion, myth and folklore',
		description: 'Public-domain translations of scriptures and traditional texts.',
		why: 'No public API is published; the site is plain pages meant for reading.',
		homepage: 'https://sacred-texts.com/',
		instructions: [{ label: 'About the archive', url: 'https://sacred-texts.com/' }]
	},
	{
		id: 'basic-fantasy',
		name: 'Basic Fantasy RPG',
		kind: 'Tabletop role-playing game: adventures and rules',
		description:
			'A free old-school fantasy game with dozens of adventure modules and campaigns, written by its community. Its text and maps are CC BY-SA, so a text they go into takes that licence.',
		why: 'The site sits behind a check that turns automated clients away, so its PDF adventures can’t be fetched from here; download one and upload it from your computer (its text layer is read).',
		homepage: 'https://www.basicfantasy.org/',
		policy: {
			label: 'Licence its books give (CC BY-SA 4.0)',
			url: 'https://creativecommons.org/licenses/by-sa/4.0/'
		},
		instructions: [{ label: 'Downloads', url: 'https://www.basicfantasy.org/downloads.html' }]
	},
	{
		id: 'one-page-dungeon',
		name: 'One Page Dungeon Contest',
		kind: 'Tabletop role-playing game: one-page adventures',
		description:
			'Hundreds of short adventures entered in a yearly contest since 2009, each released under a Creative Commons ShareAlike licence (the version differs by year).',
		why: 'No API is published, and the entries are single-page PDFs made mostly of maps, so an uploaded one gives little text.',
		homepage: 'https://www.dungeoncontest.com/',
		policy: {
			label: 'Contest rules (entries are CC BY-SA)',
			url: 'https://itch.io/jam/one-page-dungeon-contest'
		},
		instructions: [
			{ label: 'Entries on itch.io', url: 'https://itch.io/jam/one-page-dungeon-contest/entries' }
		]
	},
	{
		id: 'flow',
		name: 'Free, Libre and Open Works',
		kind: 'A catalogue of openly licensed games and settings',
		description:
			'Over a thousand works, most of them tabletop role-playing games and supplements, each listed with its licence. Check a work’s licence before using it: some listed are only partly open.',
		why: 'It is a catalogue that links to works hosted elsewhere, in many formats, rather than a source of texts.',
		homepage: 'https://sanglorian.github.io/flow/',
		policy: {
			label: 'What it counts as free',
			url: 'https://sanglorian.github.io/flow/defining-freedom'
		},
		instructions: [
			{
				label: 'Tabletop role-playing works',
				url: 'https://sanglorian.github.io/flow/tabletop-roleplaying'
			}
		]
	}
];
