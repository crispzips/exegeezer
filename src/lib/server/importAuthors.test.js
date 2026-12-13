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
