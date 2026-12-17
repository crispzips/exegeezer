import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatYears } from './formatYears.js';

test('a range of years is written short', () => {
	assert.equal(formatYears([1473, 1800]), '1473–1800');
	assert.equal(formatYears([1990, null]), '1990–now');
	assert.equal(formatYears([-800, 600]), '800\u202fBC–600');
});
