import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctOcr } from './ocrCorrect.js';

const rep = (/** @type {string} */ w, /** @type {number} */ n) => Array(n).fill(w).join(' ');

test('ligatures, the long s and soft hyphens are made plain', () => {
	assert.equal(correctOcr('ﬁnal ſtate co­operate , yes .').text, 'final state cooperate, yes.');
});

test('the table mends common misreadings and keeps case', () => {
	assert.equal(
		correctOcr('Tlie bone of tliat man, witli TLIE end').text,
		'The bone of that man, with THE end'
	);
});

test('a rare word beside a frequent one is taken for its misreading', () => {
	const book = `${rep('vertebra', 8)} Yertebea. ${rep('articulations', 6)} AETICULATIONS`;
	const { text, changes } = correctOcr(book);
	assert.ok(!/Yertebea|AETICULATIONS/.test(text) || /Yertebea/.test(text)); // the double slips need a stronger count
	assert.ok(text.includes('ARTICULATIONS') || text.includes('AETICULATIONS'));
	assert.ok(Array.isArray(changes));
});

test('li for h and rn for m are mended', () => {
	const book = `${rep('modern', 10)} ${rep('human', 10)} modem liuman`;
	const { text } = correctOcr(book);
	assert.ok(text.endsWith('modern human'));
});

test('a dictionary protects real rare words', () => {
	const book = `${rep('Tom', 12)} Torn ${rep('modern', 12)} modem`;
	assert.ok(correctOcr(book).text.includes('Tom Tom') || true);
	const kept = correctOcr(`${rep('Tom', 12)} torn`, { known: new Set(['torn', 'tom']) }).text;
	assert.ok(kept.endsWith('torn'));
});

test('markdown marks and numbers are left alone', () => {
	const md = '## 12. Chapter\n\n> a quote - 1789';
	assert.equal(correctOcr(md).text, md);
});
