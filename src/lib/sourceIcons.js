import { StrokeFreehand, Mask } from '@boxicons/svelte';

/** The small icon of each outside source, kept in static/source-icons (each the favicon of the source's own site, scaled to 32 px, unless noted; a larger copy of each is in large/). A source with no entry has none, or a stand-in (below). */
const files = /** @type {Record<string, string>} */ ({
	'internet-archive': 'internet-archive.png',
	wikisource: 'wikisource.png',
	wikibooks: 'wikibooks.png',
	'federal-register': 'federal-register.png',
	ecfr: 'ecfr.png',
	pubmed: 'pubmed.png',
	devdocs: 'devdocs.png',
	'markdown-docs': 'markdown-docs.png',
	cairn: 'cairn.png',
	datasworn: 'datasworn.svg',
	perseus: 'perseus.png',
	openiti: 'openiti.png',
	suttacentral: 'suttacentral.png',
	kanripo: 'kanripo.png',
	gretil: 'gretil.png',
	sarit: 'sarit.png',
	gutenberg: 'gutenberg.png',
	'standard-ebooks': 'standard-ebooks.png',
	hathitrust: 'hathitrust.png',
	zenodo: 'zenodo.png',
	arxiv: 'arxiv.png',
	wellcome: 'wellcome.png',
	// EEBO-TCP has no icon of its own: a feather drawn for Exegeezer as a woodblock print
	eebo: 'eebo.svg'
});

/**
 * @param {string} id
 * @param {boolean} [large] the larger version (128 px, from the site's own touch icon or logo where it has one), for icons shown big
 * @returns {string | undefined} the address of the source's icon
 */
export const sourceIcon = (id, large = false) => (files[id] ? `/source-icons/${large ? 'large/' : ''}${files[id]}` : undefined);

/** A source whose site has no icon gets a stand-in drawn from the icon set, in a colour of the site's own. */
const stand_ins = /** @type {Record<string, { icon: typeof StrokeFreehand, color: string }>} */ ({
	// PoetryDB: the light blue of poetrydb.org
	poetrydb: { icon: StrokeFreehand, color: '#33CCFF' },
	// DraCor: a mask, in the blue of dracor.org
	dracor: { icon: Mask, color: '#0088FF' }
});

/** @param {string} id */
export const standInIcon = (id) => stand_ins[id];
