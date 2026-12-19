import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowOf, plain } from './zenodo-rows.js';

/** a hit of the records API, with the given parts changed @param {any} [over] */
const hit = (over = {}) => ({
	id: 15615471,
	metadata: {
		title: '  Lease contracts   for wind energy ',
		publication_date: '2025-06-10',
		language: 'eng',
		license: { id: 'cc-by-4.0' },
		access_right: 'open',
		resource_type: { type: 'publication', subtype: 'article' },
		creators: [{ name: 'Meireles, Mariana' }, { name: ' ' }, { name: 'Traldi, Mariana' }]
	},
	files: [{ key: 'a.pdf', size: 377000 }],
	...over
});

test('a hit with a readable file becomes a row', () => {
	const r = rowOf(hit());
	assert.equal(r?.recid, 15615471);
	assert.equal(r?.fileKey, 'a.pdf');
	assert.equal(r?.kind, 'pdf');
	assert.equal(r?.title, 'Lease contracts for wind energy');
	assert.equal(r?.author, 'Meireles, Mariana; Traldi, Mariana');
	assert.equal(r?.year, 2025);
	assert.equal(r?.license, 'cc-by-4.0');
	assert.equal(r?.rtype, 'publication');
	assert.equal(r?.haystack, 'lease contracts for wind energy meireles, mariana; traldi, mariana 15615471');
});

test('a record is left out without a readable file, a title, or open access', () => {
	assert.equal(rowOf(hit({ files: [{ key: 'data.csv', size: 10 }] })), null);
	assert.equal(rowOf(hit({ files: [] })), null);
	assert.equal(rowOf(hit({ files: [{ key: 'big.pdf', size: 40_000_000 }] })), null);
	assert.equal(rowOf(hit({ metadata: { title: ' ', access_right: 'open' } })), null);
	assert.equal(rowOf(hit({ metadata: { title: 'T', access_right: 'closed' } })), null);
});

test('the preferred kind of file is chosen, and a missing year is null', () => {
	const r = rowOf(hit({ metadata: { title: 'T' }, files: [{ key: 'a.pdf', size: 5 }, { key: 'b.txt', size: 5 }] }));
	assert.equal(r?.kind, 'txt');
	assert.equal(r?.year, null);
});

test('plain takes off accents and apostrophes', () => {
	assert.equal(plain('Gödel’s Théorème'), 'gödels theoreme'.normalize('NFD').replace(/[̀-ͯ]/g, ''));
});
