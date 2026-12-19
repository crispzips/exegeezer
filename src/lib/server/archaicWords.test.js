import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archaic } from './archaicWords.js';

test('a word old in every sense is found, capitalised or not', () => {
	assert.equal(archaic('betwixt')?.word, 'betwixt');
	assert.equal(archaic('Betwixt')?.word, 'betwixt');
});

test('a word with a current sense is not, nor a name that is also an old word', () => {
	assert.equal(archaic('let'), undefined);
	assert.equal(archaic('the'), undefined);
	assert.equal(archaic('Fain'), undefined);
	assert.equal(archaic('fain')?.word, 'fain');
});
