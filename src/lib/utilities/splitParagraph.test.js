import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitParagraph } from './editText.js';

const list = () => [
	{ id: 'h', originalIndex: 0, text: '# One', level: 1 },
	{ id: 'a', originalIndex: 1, text: 'Alpha beta gamma', level: 0, title: 'T' },
	{ id: 'b', originalIndex: 2, text: 'Delta', level: 0 }
];

test('splits at the offset, keeps the id and the fields, and drops the seam whitespace', () => {
	const r = splitParagraph(list(), 'a', 11, 'new');
	assert.ok(r);
	assert.deepEqual(r.list.map((p) => p.id), ['h', 'a', 'new', 'b']);
	assert.deepEqual(r.list.map((p) => p.text), ['# One', 'Alpha beta', 'gamma', 'Delta']);
	assert.equal(r.list[1].title, 'T');
	assert.deepEqual(r.list.map((p) => p.originalIndex), [0, 1, 2, 3]);
	assert.equal(r.id, 'new');
});

test('refuses a cut that leaves a part empty, a header, or a missing paragraph', () => {
	assert.equal(splitParagraph(list(), 'a', 0), null);
	assert.equal(splitParagraph(list(), 'a', 16), null);
	assert.equal(splitParagraph(list(), 'a', 3)?.list[1].text, 'Alp'); // (a cut inside a word is allowed)
	assert.equal(splitParagraph(list(), 'h', 2), null);
	assert.equal(splitParagraph(list(), 'zzz', 2), null);
});
