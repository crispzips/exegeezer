import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findParagraphs, parseQuery, plainText } from './finder.js';

const TEXTS = [
	'Saved by grace, alone.',
	'A disgraceful work.',
	'Faith alone, without works.',
	'Ἐν ἀρχῇ ἦν ὁ λόγος',
	'בְּרֵאשִׁית בָּרָא',
	'John 3:16 (see the Gospel)'
];

/** which of TEXTS a query finds, by place @param {string} query */
const found = (query) => {
	const { test: matches } = parseQuery(query);
	const list = TEXTS.map((text) => ({ text }));
	return findParagraphs(list, matches, false).map((p) => list.indexOf(p));
};

test('a word is found anywhere, whatever its capitals and accents', () => {
	assert.deepEqual(found('GRACE'), [0, 1]);
	assert.deepEqual(found('λογος'), [3]);
	assert.deepEqual(found('ברא'), [4]);
	assert.deepEqual(found('3:16'), [5]);
});

test('AND (or nothing) asks for both, OR for either, AND binding first', () => {
	assert.deepEqual(found('alone AND grace'), [0]);
	assert.deepEqual(found('alone grace'), [0]);
	assert.deepEqual(found('gospel OR faith AND works'), [2, 5]);
	assert.deepEqual(found('(gospel OR faith) AND alone'), [2]);
});

test('AND and OR in small letters are only words', () => {
	assert.deepEqual(found('gospel or faith'), []);
});

test('a quoted phrase is whole words side by side, in order', () => {
	assert.deepEqual(found('"grace alone"'), [0]);
	assert.deepEqual(found('"alone grace"'), []);
	assert.deepEqual(found('"grace"'), [0]);
	assert.deepEqual(found('“faith alone”'), [2]);
});

test('a regular expression is matched as written', () => {
	assert.deepEqual(found('/grac(e\\b|ious)/'), [0]);
	assert.deepEqual(found('/gospel/'), []);
	assert.deepEqual(found('/gospel/i'), [5]);
	assert.deepEqual(found('/\\d+:\\d+/ OR faith'), [2, 5]);
});

test('a half-typed query asks for what is there', () => {
	assert.deepEqual(found('faith AND'), [2]);
	assert.deepEqual(found('(faith OR gospel'), [2, 5]);
	assert.deepEqual(found('faith)'), [2]);
	assert.deepEqual(found('"faith al'), []);
	assert.equal(parseQuery(' AND "" ').test, null);
});

test('a regular expression that can’t be read says so', () => {
	const { test: matches, error } = parseQuery('/(/');
	assert.equal(matches, null);
	assert.ok(error);
});

test('headings show only over what is found, and the whole list is remembered', () => {
	const list = [
		{ level: 1, text: '# One' },
		{ text: 'nothing' },
		{ level: 1, text: '# Two' },
		{ level: 2, text: '## Inner' },
		{ text: 'a **w**ord[^1]' },
		{ text: '[^1]: a note' }
	];
	const out = findParagraphs(list, parseQuery('word').test, true);
	assert.deepEqual(out, [list[2], list[3], list[4]]);
	assert.equal(/** @type {any} */ (out).definedIn, list);
});

test('Markdown marks are not searched', () => {
	assert.equal(plainText('## A [link](http://x.test) in *italics*, snake_case'), 'A link in italics, snake_case');
});

test('what is found is placed in the text as written', () => {
	/** the parts of `text` that `query` marks */
	const marked = (/** @type {string} */ query, /** @type {string} */ text) => parseQuery(query).spans(text).map(([a, b]) => text.slice(a, b));
	assert.deepEqual(marked('grace', 'Grace, disgrace'), ['Grace', 'grace']);
	assert.deepEqual(marked('λογος', 'ὁ λόγος'), ['λόγος']);
	assert.deepEqual(marked('λογος', 'ὁ λόγος'.normalize('NFD')), ['λόγος'.normalize('NFD')]);
	assert.deepEqual(marked('ברא', 'בָּרָא'), ['בָּרָא']);
	assert.deepEqual(marked('"by grace"', 'saved by,  grace'), ['by,  grace']);
	assert.deepEqual(marked('/gr.c/ OR race', 'a grace'), ['grace']);
	assert.deepEqual(marked('/x*/', 'grace'), []);
});
