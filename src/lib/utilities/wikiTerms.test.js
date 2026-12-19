import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidates, chosen } from './wikiTerms.js';

const terms = (/** @type {string} */ text) => candidates(text).map((c) => c.term);

test('names, pairs and single words are offered, little words left out', () => {
	const found = terms('They met at the Council of Trent, where natural selection was unknown.');
	for (const t of ['Council of Trent', 'Trent', 'natural selection', 'selection']) assert.ok(found.includes(t), t);
	assert.ok(!found.includes('the'));
	assert.ok(!found.includes('They'));
});

test("a sentence's first word is checked like any other; a name within it is taken for a noun", () => {
	const found = candidates('Water fed London.');
	assert.equal(found.find((c) => c.term === 'water')?.proper, false);
	assert.equal(found.find((c) => c.term === 'London')?.proper, true);
});

test('a word after a determiner says so', () => {
	const found = candidates('I heard a fly buzz');
	assert.equal(found.find((c) => c.term === 'fly')?.det, true);
	assert.equal(found.find((c) => c.term === 'buzz')?.det, false);
});

test('the longest term with an article wins', () => {
	const text = 'a study of natural selection';
	const marked = chosen(candidates(text), new Map([['natural selection', 'Natural selection'], ['selection', 'Selection']]));
	assert.deepEqual(marked.map((c) => text.slice(c.start, c.end)), ['natural selection']);
});
