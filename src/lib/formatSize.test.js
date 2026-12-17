import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSize } from './formatSize.js';

test('sizes are written short', () => {
	const cases = [[50, '50'], [999, '999'], [1000, '1k'], [1552, '1.6k'], [9949, '9.9k'], [13713, '14k'], [204960, '205k'], [999_499, '999k'], [999_500, '1M'], [1_087_075, '1.1M'], [36_700_000, '36.7M']];
	for (const [n, out] of cases) assert.equal(formatSize(Number(n)), out);
});
