import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, parseLine, cleanTitle, readableAuthor, languageName } from './hathitrust-rows.js';

/** a Hathifile line with the given fields set @param {Record<string, string>} set */
const line = (set) => FIELDS.map((f) => set[f] ?? '').join('\t');

test('a public-domain volume becomes a row, with its catalogue punctuation tidied', () => {
	const v = parseLine(
		line({ htid: 'uc1.b3090', rights: 'pd', ht_bib_key: '123', description: 'v.2', title: 'Pride and prejudice /', author: 'Austen, Jane, 1775-1817.', rights_date_used: '1813', lang: 'eng' })
	);
	assert.deepEqual(v, {
		htid: 'uc1.b3090',
		title: 'Pride and prejudice',
		author: 'Jane Austen (1775-1817)',
		year: 1813,
		lang: 'eng',
		volume: 'v.2',
		bibKey: '123',
		haystack: 'pride and prejudice jane austen (1775-1817) uc1.b3090'
	});
});

test('only pd is kept: pdus, in-copyright and short lines are left out', () => {
	assert.equal(parseLine(line({ htid: 'a.1', rights: 'pdus', title: 'T' })), null);
	assert.equal(parseLine(line({ htid: 'a.2', rights: 'ic', title: 'T' })), null);
	assert.equal(parseLine(line({ htid: 'a.3', rights: 'pd', title: '' })), null);
	assert.equal(parseLine('a.4\tallow\tpd'), null);
});

test('a date that is not a year (uuuu, 9999 ranges) is no year', () => {
	assert.equal(parseLine(line({ htid: 'a.5', rights: 'pd', title: 'T', rights_date_used: 'uuuu' }))?.year, null);
});

test('titles and authors lose their trailing marks; odd authors are kept as given', () => {
	assert.equal(cleanTitle('Faust :  eine Tragödie ;'), 'Faust : eine Tragödie');
	assert.equal(readableAuthor('Goethe, Johann Wolfgang von, 1749-1832.'), 'Johann Wolfgang von Goethe (1749-1832)');
	assert.equal(readableAuthor('United States. Congress.'), 'United States. Congress');
});

test('MARC language codes get names, including the ones that differ from ISO', () => {
	assert.equal(languageName('eng'), 'English');
	assert.equal(languageName('ger'), 'German');
	assert.equal(languageName('fre'), 'French');
	assert.equal(languageName('zzz'), 'zzz');
});
