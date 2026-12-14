import { test } from 'node:test';
import assert from 'node:assert/strict';
import { search } from './sarit.js';
import CATALOGUE from './sarit-catalog.json' with { type: 'json' };

test('search finds a text by title or author without the diacritics', async () => {
	assert.equal((await search('manu'))[0].id, 'manusmrti');
	assert.ok((await search('dharmakirti')).every((r) => r.author === 'Dharmakīrti'));
	assert.equal((await search('mahabharata')).length, 18);
});

test('the Mahābhārata’s parvans are found by their Sanskrit or Devanagari names and kept in order', async () => {
	assert.equal((await search('adiparva'))[0].id, 'mahabharata-devanagari:01');
	assert.equal((await search('शान्तिपर्व'))[0].id, 'mahabharata-devanagari:12');
	const ids = (await search('mahabharata')).map((r) => r.id);
	assert.deepEqual(ids, [...ids].sort());
});

test('a file named in the search is found by its name', async () => {
	assert.equal((await search('skandapurana'))[0].id, 'skandapurana');
});

test('the parts of a large file are contiguous byte ranges, and titles are unique', () => {
	const parts = CATALOGUE.filter((r) => r.part);
	assert.ok(parts.length >= 18);
	for (let i = 1; i < parts.length; i++) assert.equal(parts[i].part.start, parts[i - 1].part.end);
	const titles = CATALOGUE.map((r) => r.title);
	assert.equal(new Set(titles).size, titles.length);
});
