import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitParagraphs } from './splitParagraphs.js';

const texts = (/** @type {string} */ s, md = true) => splitParagraphs(s, md).map((p) => p.text);

test('a bulleted list joins the paragraph above it', () => {
	assert.deepEqual(texts('Intro:\n- one\n- two\nNext'), ['Intro:\n- one\n- two', 'Next']);
	assert.deepEqual(texts('Intro:\n\n1. one\n2. two'), ['Intro:\n1. one\n2. two']);
});
test('nested items keep their indentation', () => {
	assert.deepEqual(texts('Intro\n- one\n  - sub'), ['Intro\n- one\n  - sub']);
});
test('a list under a header, or first in the text, is its own paragraph', () => {
	assert.deepEqual(texts('# Head\n- a\n- b'), ['# Head', '- a\n- b']);
	assert.deepEqual(texts('- a\n- b'), ['- a\n- b']);
});
test('plain text and rules are untouched', () => {
	assert.deepEqual(texts('Intro\n- one', false), ['Intro', '- one']);
	assert.deepEqual(texts('Intro\n* * *'), ['Intro', '* * *']);
});

test('lines ending in a backslash are one paragraph, broken where they were', () => {
	assert.deepEqual(splitParagraphs('**A.** one\\\ntwo\\\nthree\n\n**B.** four', true).map((p) => p.text), ['**A.** one\ntwo\nthree', '**B.** four']);
});
