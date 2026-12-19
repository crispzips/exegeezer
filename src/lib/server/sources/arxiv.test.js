import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, prepareHtml, htmlToText } from './arxiv.js';

const FEED = `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
<entry>
  <id>http://arxiv.org/abs/1706.03762v7</id>
  <published>2017-06-12T17:57:34Z</published>
  <title>Attention Is All
  You Need</title>
  <summary>  The dominant sequence &amp; transduction models.  </summary>
  <author><name>Ashish Vaswani</name></author>
  <author><name>Noam Shazeer</name></author>
  <arxiv:primary_category term="cs.CL" scheme="http://arxiv.org/schemas/atom"/>
  <arxiv:journal_ref>NIPS 2017</arxiv:journal_ref>
</entry>
</feed>`;

test('an Atom feed becomes papers: id without version, tidy title and abstract, authors, category', () => {
	const [p] = parseFeed(FEED);
	assert.equal(p.id, '1706.03762');
	assert.equal(p.title, 'Attention Is All You Need');
	assert.equal(p.summary, 'The dominant sequence & transduction models.');
	assert.deepEqual(p.authors, ['Ashish Vaswani', 'Noam Shazeer']);
	assert.equal(p.published, '2017-06-12');
	assert.equal(p.category, 'cs.CL');
	assert.equal(p.journal, 'NIPS 2017');
});

test('an old-style id keeps its subject and slash', () => {
	const [p] = parseFeed(
		'<entry><id>http://arxiv.org/abs/hep-th/9901001v2</id><title>T</title></entry>'
	);
	assert.equal(p.id, 'hep-th/9901001');
});

const PAGE = `<html><body><article class="ltx_document">
<h1 class="ltx_title ltx_title_document">The Title</h1>
<div class="ltx_authors">A. Author</div>
<div class="ltx_abstract"><h6 class="ltx_title ltx_title_abstract">Abstract</h6><p class="ltx_p">We show that
<math alttext="a&lt;b" display="inline"><mi>a</mi></math> holds.</p></div>
<section class="ltx_section"><h2 class="ltx_title ltx_title_section"><span class="ltx_tag ltx_tag_section">1 </span>Introduction</h2>
<p class="ltx_p">Text here.<span class="ltx_note"><span class="ltx_note_content">A footnote.</span></span></p>
<figure class="ltx_figure"><figcaption>Fig 1</figcaption></figure>
<section class="ltx_subsection"><h3 class="ltx_title">Detail</h3><p>More.</p></section>
</section>
<section class="ltx_bibliography"><h2>References</h2><p>[1] Somebody</p></section>
</article></body></html>`;

test('a formula becomes its TeX between dollar signs, kept as text', () => {
	assert.match(prepareHtml(PAGE), /\$a&lt;b\$/);
});

test('an arXiv HTML paper becomes Markdown: abstract and sections as headings, no title, authors, figures, footnotes or references', () => {
	const md = htmlToText(PAGE);
	assert.match(md, /^# Abstract/m);
	assert.match(md, /^# 1 Introduction/m);
	assert.match(md, /^## Detail/m);
	assert.match(md, /We show that \$a<b\$ holds\./);
	assert.doesNotMatch(md, /The Title|A\. Author|Fig 1|A footnote|Somebody|References/);
});

test('a search requires its telling words and leaves out the common ones', async () => {
	const { terms } = await import('./arxiv.js');
	assert.equal(terms('attention is all you need'), 'all:attention AND all:need');
	assert.equal(terms('the'), 'all:the');
});

test('only the paper’s own article is read, not the page around it', () => {
	assert.doesNotMatch(htmlToText(`<body><div>Report GitHub Issue</div>${PAGE}</body>`), /GitHub/);
});
