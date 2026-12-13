import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorNames, fromOpenSources } from './importAuthors.js';

test('authors are named exactly as the details name them', () => {
	assert.deepEqual(authorNames([{ source: 'SuttaCentral', author: 'Bhikkhu Sujato' }]), ['Bhikkhu Sujato']);
	assert.deepEqual(authorNames([{ source: 'Perseus Digital Library', author: ' Plato ; Aristotle;; ' }]), ['Plato', 'Aristotle']);
});

test('the same author in several details counts once', () => {
	assert.deepEqual(authorNames([{ source: 'OpenITI', author: 'Ibn Khaldun' }, { source: 'OpenITI', author: 'Ibn Khaldun' }]), ['Ibn Khaldun']);
});

test('details that are not from one of our libraries name no one', () => {
	assert.deepEqual(authorNames([{ source: 'Somewhere else', author: 'Nobody' }, { author: 'No source' }]), []);
	assert.deepEqual(fromOpenSources([{ source: 'Evil' }, { source: 'Wikisource' }]), [{ source: 'Wikisource' }]);
	assert.deepEqual(authorNames(null), []);
});

test('a name too long for a persona, and more than ten authors, are dropped', () => {
	assert.deepEqual(authorNames([{ source: 'OpenITI', author: 'x'.repeat(101) }]), []);
	const many = Array.from({ length: 15 }, (_, i) => `Author ${i}`).join(';');
	assert.equal(authorNames([{ source: 'OpenITI', author: many }]).length, 10);
});

test('each author has the years the details give it, in order', async () => {
	const { authors } = await import('./importAuthors.js');
	const found = authors([{ source: 'Kanripo', author: '元帝;歐陽詢', authorYears: 'lived:0508..0555,reigned:0552..0555;lived:0557..0641' }]);
	assert.deepEqual(found.map((a) => a.name), ['元帝', '歐陽詢']);
	assert.equal(found[0].years.length, 2);
	assert.deepEqual(found[1].years, [{ kind: 'lived', from: '0557', to: '0641' }]);
});

test('an author with no years, or years that are wrong, has none', async () => {
	const { authors } = await import('./importAuthors.js');
	assert.deepEqual(authors([{ source: 'Kanripo', author: 'A;B', authorYears: ';lived:12..34' }]).map((a) => a.years), [[], []]);
	assert.deepEqual(authors([{ source: 'Kanripo', author: 'A' }])[0].years, []);
});

test('one name with different years is two authors; with the same years, one', async () => {
	const { authors } = await import('./importAuthors.js');
	const a = authors([{ source: 'Kanripo', author: '元帝;元帝;元帝', authorYears: 'reigned:0552..0555;reigned:-0049..-0033;reigned:0552..0555' }]);
	assert.equal(a.length, 2);
	assert.deepEqual(authorNames([{ source: 'Kanripo', author: '元帝;元帝', authorYears: 'reigned:0552..0555;reigned:-0049..-0033' }]), ['元帝']);
});

test('an author carries the English form of its name the details give, in order', async () => {
	const { authors } = await import('./importAuthors.js');
	const found = authors([{ source: 'Kanripo', author: '孔子;Kalidasa', authorEnglish: 'Confucius;Kalidasa', authorEnglishFrom: 'wikidata;original' }]);
	assert.deepEqual(found.map((a) => [a.english, a.englishFrom]), [['Confucius', 'wikidata'], ['Kalidasa', 'original']]);
	assert.equal(authors([{ source: 'Kanripo', author: 'A' }])[0].english, undefined);
});
