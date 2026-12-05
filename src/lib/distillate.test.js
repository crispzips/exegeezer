import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISTILLATE_SENTENCE_MAX, distillateProblem, sentencesOf } from '#lib/distillate.js';

test('sbd keeps abbreviations inside a sentence', () => {
	assert.equal(sentencesOf('As Dr. Smith et al. argued, e.g. in 1972, the seed was the thing.').length, 1);
});

test('a footnote marker does not hide the end of a sentence', () => {
	assert.deepEqual(sentencesOf('It was shorthand.[^106] When Cullather wrote, it was seeds.'), ['It was shorthand.', 'When Cullather wrote, it was seeds.']);
});

test('a paragraph distillate is one sentence', () => {
	assert.equal(distillateProblem('One thing happened.', 'paragraph'), null);
	assert.match(distillateProblem('One thing happened. Then another.', 'paragraph') ?? '', /one sentence; this one has 2/);
});

test('an empty distillate is none', () => {
	assert.equal(distillateProblem('', 'paragraph'), null);
	assert.equal(distillateProblem('   ', 'section'), null);
	assert.equal(distillateProblem(undefined, 'section'), null);
});

test('a section takes 1 or 3 sentences, never 2, at any level', () => {
	const n = (/** @type {number} */ k) => Array.from({ length: k }, (_, i) => `Sentence number ${i + 1} is here.`).join(' ');
	for (const k of [1, 3]) assert.equal(distillateProblem(n(k), 'section'), null);
	for (const k of [2, 4, 5]) assert.match(distillateProblem(n(k), 'section') ?? '', /1 or 3 sentences/);
});

test('no sentence may pass the character limit', () => {
	const at = 'A' + 'a'.repeat(DISTILLATE_SENTENCE_MAX - 2) + '.';
	assert.equal(at.length, DISTILLATE_SENTENCE_MAX);
	assert.equal(distillateProblem(at, 'paragraph'), null);
	assert.match(distillateProblem('A' + 'a'.repeat(DISTILLATE_SENTENCE_MAX - 1) + '.', 'paragraph') ?? '', /at most 500 characters; this one has 501/);
	assert.match(distillateProblem(`Short one. ${'B' + 'b'.repeat(DISTILLATE_SENTENCE_MAX)}. Short three.`, 'section') ?? '', /sentence 2 has 502/);
});

test('a message can name what it is about', () => {
	assert.match(distillateProblem('One thing happened here. Then another happened.', 'paragraph', "A comment's") ?? '', /^A comment's distillate is one sentence/);
});

test('sbd reads a lone one-word sentence as a possible abbreviation (a known quirk)', () => {
	assert.equal(sentencesOf('One. Two here. Three there.').length, 2);
});
