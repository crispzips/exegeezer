import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glossary } from './glossaryWords.js';

test('a headword is found, capitalised or in the long s, with the glossaries that list it', () => {
	assert.equal(glossary('avouch')?.word, 'avouch');
	assert.equal(glossary('Avouch')?.word, 'avouch');
	assert.equal(glossary('avouch'.replace('s', 'ſ'))?.word, 'avouch');
	assert.equal(glossary('baſe')?.word, 'base');
	assert.match(glossary('banquet')?.books.join(' ') ?? '', /Mayhew/);
});

test('a word in no glossary, and a word read doubtfully from a scan, are not found', () => {
	assert.equal(glossary('the'), undefined);
	assert.equal(glossary('and'), undefined);
	assert.equal(glossary('methougllts'), undefined);
});
