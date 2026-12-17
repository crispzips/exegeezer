import { test } from 'node:test';
import assert from 'node:assert/strict';
import { datedAs, winnow, dayRange } from './years.js';

test('a source\'s date is read as years', () => {
	assert.deepEqual(datedAs('1850'), { years: [1850, 1850] });
	assert.deepEqual(datedAs('1850-1900'), { years: [1850, 1900] });
	assert.deepEqual(datedAs(''), {});
	assert.deepEqual(datedAs(undefined), {});
});

test('results are narrowed to a range of years, and those without a date are kept', () => {
	const r = [{ id: 'a', years: /** @type {[number, number]} */ ([1850, 1850]) }, { id: 'b', years: /** @type {[number, number]} */ ([1690, 1720]) }, { id: 'c' }];
	assert.deepEqual(winnow(r, 1800, 1900).map((x) => x.id), ['a', 'c']);
	assert.deepEqual(winnow(r, 1700, 1700).map((x) => x.id), ['b', 'c']);
	assert.deepEqual(winnow(r, undefined, 1800).map((x) => x.id), ['b', 'c']);
	assert.equal(winnow(r, undefined, undefined), r);
});

test('a range of years is given as days', () => {
	assert.deepEqual(dayRange(2000, 2005), { from: '2000-01-01', to: '2005-12-31' });
	assert.deepEqual(dayRange(undefined, 1850), { from: null, to: '1850-12-31' });
	assert.deepEqual(dayRange(700, undefined), { from: '0700-01-01', to: null });
	assert.deepEqual(dayRange(-5, 20000), { from: null, to: null });
});
