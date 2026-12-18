import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankOf, LISTED } from './wordFrequencies.js';

test('common words have low places, rare ones high, and unlisted ones none', () => {
	assert.ok(rankOf('the') <= 3);
	assert.ok(rankOf('house') < 2000);
	assert.ok(rankOf('gossamer') > 10000);
	assert.equal(rankOf('methougllts'), 0);
	assert.ok(LISTED > 90000);
});

test('capitals and early spellings are read as the modern word', () => {
	assert.equal(rankOf('House'), rankOf('house'));
	assert.equal(rankOf('hovſe'), rankOf('house'));
});
