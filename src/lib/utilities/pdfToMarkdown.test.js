import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pdfToMarkdown, PdfError } from './pdfToMarkdown.js';
import { makePdf } from './pdfFixture.js';

/** a page of body text lines (11 pt, 14 pt apart from the top margin) with a running header and a page number */
const page = (/** @type {number} */ n, /** @type {string[]} */ body, extra = /** @type {any[]} */ ([])) => [
	['The Collected Letters', 9, 72, 760],
	...extra,
	...body.map((t, i) => /** @type {[string, number, number, number]} */ ([t, 11, 72, 700 - i * 14])),
	[String(n), 9, 300, 40]
];

test('lines are joined into paragraphs, running headers and page numbers are dropped, and hyphenated words are mended', async () => {
	const pages = [
		page(1, ['The first paragraph begins on this line and runs on to a sec-', 'ond line that ends a sentence of its own accord.'], [['A Title', 20, 72, 730]]),
		page(2, ['and carries over the page break without a stop', 'until it finally ends here.']),
		page(3, ['Another page of the same book.']),
		page(4, ['Yet one more page of it.'])
	];
	const { markdown, pages: n } = await pdfToMarkdown(makePdf(pages));
	assert.equal(n, 4);
	const lines = markdown.split('\n');
	assert.equal(lines[0], '# A Title');
	assert.match(lines[1], /^The first paragraph begins on this line and runs on to a second line that ends a sentence of its own accord\./);
	assert.doesNotMatch(markdown, /Collected Letters/);
	assert.doesNotMatch(markdown, /^\d$/m);
});

test('a gap between lines starts a new paragraph', async () => {
	const { markdown } = await pdfToMarkdown(
		makePdf([
			[
				['One paragraph of some length, set in the body type,', 11, 72, 700],
				['finishing on its second line.', 11, 72, 686],
				['The next paragraph, after a blank line, with enough words in it.', 11, 72, 650]
			]
		])
	);
	assert.deepEqual(markdown.split('\n'), [
		'One paragraph of some length, set in the body type, finishing on its second line.',
		'The next paragraph, after a blank line, with enough words in it.'
	]);
});

test('larger type makes headings, the largest a top-level one', async () => {
	const { markdown } = await pdfToMarkdown(
		makePdf([
			[
				['Book Title', 24, 72, 740],
				['Chapter One', 16, 72, 700],
				['Body text of the first chapter goes here, plainly.', 11, 72, 670],
				['More body text of the first chapter follows directly after.', 11, 72, 656]
			]
		])
	);
	assert.deepEqual(markdown.split('\n').slice(0, 2), ['# Book Title', '## Chapter One']);
});

test('a PDF with no text layer is refused with a clear error', async () => {
	await assert.rejects(pdfToMarkdown(makePdf([[], []])), (e) => e instanceof PdfError && e.code === 'no-text');
});

test('something that is not a PDF is refused as damaged, and a long one as too long', async () => {
	await assert.rejects(pdfToMarkdown(new TextEncoder().encode('not a pdf')), (e) => e instanceof PdfError && e.code === 'damaged');
	await assert.rejects(pdfToMarkdown(makePdf([page(1, ['text text text text text text text text']), page(2, ['more text text text text'])]), { maxPages: 1 }), (e) => e instanceof PdfError && e.code === 'too-long');
});

/** a column of lines (11 pt) from the top of a page, at the given left edge */
const column = (/** @type {string[]} */ lines, /** @type {number} */ x, y = 690) =>
	lines.map((t, i) => /** @type {[string, number, number, number]} */ ([t, 11, x, y - i * 14]));

/** filler lines of body text, so that a column has enough in it to be one */
const filler = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => `Filler line number ${i + 1} of a column.`);

test('a page in two columns is read down the left column, then down the right, under a title across both', async () => {
	const left = ['The left column opens a sentence that is', 'long enough to run on into the next', 'line, before it ends here for good.', ...filler(5)];
	const right = ['The right column carries on, and then', 'ends its own first paragraph here.', ...filler(6)];
	const page = [['Across Both Columns', 20, 72, 740], ...column(left, 72), ...column(right, 330)];
	const { markdown } = await pdfToMarkdown(makePdf([/** @type {any} */ (page)]));
	const lines = markdown.split('\n');
	assert.equal(lines[0], '# Across Both Columns');
	assert.match(lines[1], /^The left column opens a sentence that is long enough to run on into the next line, before it ends here for good\./);
	assert.ok(markdown.indexOf('Filler line number 5 of a column.') < markdown.indexOf('The right column carries on'));
	assert.doesNotMatch(markdown, /for good\. The right/);
});

test('a sentence running from the bottom of one column to the top of the next is one paragraph', async () => {
	const left = [...filler(7), 'The left column holds the start of a', 'sentence that has not yet come to its', 'end and so it is carried across'];
	const right = ['to the head of the right column, where it', 'finishes. Another sentence follows it, to', 'fill the line out a little more.', ...filler(7)];
	const { markdown } = await pdfToMarkdown(makePdf([/** @type {any} */ ([...column(left, 72), ...column(right, 330)])]));
	assert.match(markdown, /carried across to the head of the right column, where it finishes\./);
});

test('a contents page, with titles on the left and page numbers on the right, is not taken for columns', async () => {
	const titles = ['Chapter One: The Beginning', 'Chapter Two: The Middle Part', 'Chapter Three: Nearly Done', 'Chapter Four: The Very End', 'Appendix A: Some Notes', 'Appendix B: More Notes', 'Index of Names and Places'];
	const rows = titles.flatMap((t, i) => [[t, 11, 72, 690 - i * 20], [String(10 + i * 30), 11, 480, 690 - i * 20]]);
	const { markdown } = await pdfToMarkdown(makePdf([/** @type {any} */ (rows)]));
	assert.match(markdown, /Chapter One: The Beginning 10/);
});
