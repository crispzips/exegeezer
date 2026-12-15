import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linesToMarkdown } from './ocrLayout.js';

/** a page of lines from [text, indent, width] rows, 50 px high and 52 px apart, from y = 300 */
const page = (/** @type {[string, number?, number?][]} */ rows, top = 300) =>
	rows.map(([text, indent = 0, w = 1750 - indent], i) => ({
		text,
		x: 296 + indent,
		y: top + i * 52,
		w,
		h: 50
	}));

/** @param {string} t */

const PAGE_ONE = page([
	['The first paragraph begins here and runs on across', 53],
	['a second line, and ends on a third that is short.', 0, 900],
	['The second paragraph follows with no indent but', 53],
	['carries on, with a hyphen-', 0],
	['ated word at its end.', 0, 700],
	...Array.from(
		{ length: 8 },
		(_, i) => /** @type {[string]} */ ([`Filler line number ${i} of the page runs full width`])
	)
]);
const PAGE_TWO = page([
	['ated words that run over the page and finish here.', 0, 1000],
	['A third paragraph starts.', 53, 600]
]);

test('an indented line begins a paragraph; lines are joined and a hyphenated word is mended', () => {
	const md = linesToMarkdown([PAGE_ONE]);
	const paras = md.split('\n\n');
	assert.match(
		paras[0],
		/^The first paragraph begins here and runs on across a second line, and ends on a third that is short\.$/
	);
	assert.match(
		paras[1],
		/^The second paragraph follows with no indent but carries on, with a hyphenated word at its end\./
	);
});

test('a paragraph with no sentence end carries over a page break; one that ended does not', () => {
	const open = linesToMarkdown([
		page([
			...Array.from(
				{ length: 9 },
				(_, i) => /** @type {[string]} */ ([`Full line ${i} runs across the page without ending`])
			),
			['and so it goes on, unfinished', 0, 900]
		]),
		PAGE_TWO
	]);
	assert.match(open, /unfinished ated words that run over the page and finish here\./);
	const done = linesToMarkdown([PAGE_ONE, PAGE_TWO]);
	assert.doesNotMatch(done, /at its end\.[^\n]*\n\nated words|Filler line 7[^\n]*ated words/);
});

test('page numbers and running heads are dropped, a short capitals line standing apart is a heading', () => {
	const pages = Array.from({ length: 4 }, (_, n) => [
		{ text: 'GRAY’S ANATOMY.', x: 800, y: 100, w: 600, h: 50 },
		...page(
			[
				...(n === 1
					? /** @type {[string, number?, number?][]} */ ([['THE SKULL.', 500, 400]])
					: []),
				...Array.from(
					{ length: 10 },
					(_, i) =>
						/** @type {[string, number?, number?]} */ ([
							`Line ${i} of page ${n} is set in the usual way across the page.`
						])
				),
				[String(100 + n), 800, 60]
			],
			260
		)
	]);
	const md = linesToMarkdown(pages);
	assert.doesNotMatch(md, /GRAY’S ANATOMY/);
	assert.doesNotMatch(md, /^10\d$/m);
	assert.match(md, /^## THE SKULL\.$/m);
});

test('specks and no pages give nothing', () => {
	assert.equal(linesToMarkdown([]), '');
	assert.equal(linesToMarkdown([[{ text: '| . ~', x: 1, y: 1, w: 9, h: 9 }]]), '');
});

test('with a printed contents, headings are its entries found in the text, in its order; a figure label is not one', () => {
	const contents = [
		{ text: 'CONTENTS.', x: 700, y: 100, w: 500, h: 60 },
		{ text: 'The Forearm.', x: 700, y: 200, w: 500, h: 60 },
		...['Elbow Joint', 'Wrist Joint'].map((text, i) => ({
			text: `${text} . . . ${10 + i}`,
			x: 200,
			y: 300 + i * 50,
			w: 800,
			h: 50
		}))
	];
	const text = page(
		[
			['THE FOREARM.', 500, 500],
			...Array.from(
				{ length: 6 },
				(_, i) =>
					/** @type {[string]} */ ([`Line ${i} of the forearm text runs across the page here.`])
			),
			['ELBOW JOINT', 0, 400],
			['Fig. 90.—Elbow Joint', 0, 600],
			...Array.from(
				{ length: 6 },
				(_, i) =>
					/** @type {[string]} */ ([`Line ${i} about the elbow runs across the whole page too.`])
			),
			['The Wrist Joint.', 500, 500],
			...Array.from(
				{ length: 4 },
				(_, i) =>
					/** @type {[string]} */ ([`Line ${i} about the wrist is set across the page as well.`])
			)
		],
		260
	);
	const md = linesToMarkdown([contents, text], { contentsPages: [0] });
	const heads = md.split('\n\n').filter((b) => b.startsWith('#'));
	assert.deepEqual(heads, ['# THE FOREARM.', '## ELBOW JOINT', '### The Wrist Joint.']);
});
