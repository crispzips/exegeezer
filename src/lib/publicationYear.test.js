import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicationYear } from '#lib/publicationYear.js';

test('the year in a published note', () => {
	assert.equal(publicationYear([{ published: 'Standard Ebooks edition of 2018' }]), 2018);
	assert.equal(publicationYear([{ published: 'Added to Project Gutenberg in 2004' }]), 2004);
});
test('none where there is no note or no year', () => {
	assert.equal(publicationYear(null), null);
	assert.equal(publicationYear([]), null);
	assert.equal(publicationYear([{ published: '' }]), null);
	assert.equal(publicationYear([{ published: 'long ago' }]), null);
	assert.equal(publicationYear([{ published: 'in 12345' }]), null);
	assert.equal(publicationYear([{ published: 'in 0999' }]), null);
});
