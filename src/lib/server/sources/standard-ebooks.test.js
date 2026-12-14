import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPackage, search, toMarkdown } from './standard-ebooks.js';

test('the package gives the text files in reading order, without the ebook furniture', () => {
	const opf = `<package><metadata><dc:title id="title">A Book</dc:title><dc:creator id="a">Some One</dc:creator><dc:language>en-GB</dc:language><dc:date>2014-05-25T00:00:00Z</dc:date></metadata>
<manifest><item href="text/chapter-2.xhtml" id="c2"/><item href="text/titlepage.xhtml" id="t"/><item href="text/chapter-1.xhtml" id="c1"/><item href="css/core.css" id="css"/><item href="text/endnotes.xhtml" id="e"/></manifest>
<spine><itemref idref="t"/><itemref idref="c1"/><itemref idref="c2"/><itemref idref="e"/></spine></package>`;
	const p = readPackage(opf);
	assert.deepEqual(p.files, ['text/chapter-1.xhtml', 'text/chapter-2.xhtml', 'text/endnotes.xhtml']);
	assert.equal(p.title, 'A Book');
	assert.deepEqual(p.authors, ['Some One']);
	assert.equal(p.date, '2014');
});

test('note references become [n], notes begin with their number, and headings keep their depth', () => {
	const md = toMarkdown(
		'<html><body><section><h3>Chapter</h3><p>Text<a href="endnotes.xhtml#note-1" id="noteref-1" epub:type="noteref">1</a> goes on.</p></section></body></html>'
	);
	assert.equal(md, '### Chapter\n\nText [1] goes on.');
	const notes = toMarkdown(
		'<body><h2>Endnotes</h2><ol><li id="note-1"><p>A note. <a href="c.xhtml#noteref-1" epub:type="backlink">↩</a></p></li></ol></body>'
	);
	assert.equal(notes, '## Endnotes\n\n[1] A note.');
});

test('search finds a title or author, exact titles first', async () => {
	const r = await search('pride and prejudice');
	assert.equal(r[0].id, 'jane-austen/pride-and-prejudice');
	assert.ok((await search('austen')).every((x) => /austen/i.test(x.author ?? '')));
});
