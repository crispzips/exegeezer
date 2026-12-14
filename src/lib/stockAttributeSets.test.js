import test from 'node:test';
import assert from 'node:assert/strict';
import { STOCK_SETS } from './stockAttributeSets.js';
import { checkAttribute } from './attributes.js';

test('every stock attribute is valid, and names are not repeated within a set', () => {
	for (const set of STOCK_SETS) {
		assert.ok(set.credit && set.licence && set.source, `${set.name} carries its credit`);
		const seen = new Set();
		for (const a of set.attributes) {
			const r = checkAttribute({ description: '', minimum: '', maximum: '', ...a });
			assert.ok('value' in r, `${set.name}: ${a.name}: ${'error' in r ? r.error : ''}`);
			assert.ok(!seen.has(a.name), `${set.name} repeats ${a.name}`);
			seen.add(a.name);
		}
	}
});
