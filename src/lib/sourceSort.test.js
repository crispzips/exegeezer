import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextSort, sortRows } from './sourceSort.js';

const row = (/** @type {string} */ name, /** @type {number | undefined} */ size) => ({ s: { id: name + size, size }, g: { name } });
const rows = [row('Misc', 5), row('Classical', undefined), row('Misc', 50), row('Coding', 1)];
const ids = (/** @type {typeof rows} */ list) => list.map((r) => r.s.id);

test('a sort button goes one way, the other, then back', () => {
	const size = nextSort(null, 'size');
	assert.deepEqual(size, { by: 'size', up: false });
	assert.deepEqual(nextSort(size, 'size'), { by: 'size', up: true });
	assert.equal(nextSort(nextSort(size, 'size'), 'size'), null);
	assert.deepEqual(nextSort(size, 'category'), { by: 'category', up: true });
});

test('rows sort by size and by category, unknown sizes last', () => {
	assert.deepEqual(ids(sortRows(rows, { by: 'size', up: false })), ['Misc50', 'Misc5', 'Coding1', 'Classicalundefined']);
	assert.deepEqual(ids(sortRows(rows, { by: 'size', up: true })), ['Coding1', 'Misc5', 'Misc50', 'Classicalundefined']);
	assert.deepEqual(ids(sortRows(rows, { by: 'category', up: true })), ['Classicalundefined', 'Coding1', 'Misc5', 'Misc50']);
	assert.equal(sortRows(rows, null), rows);
});

test('rows sort by years, earliest first, open-ended last among equals, unknown last', () => {
	const r = (/** @type {string} */ id, /** @type {[number, number | null] | undefined} */ years) => ({ s: { id, years }, g: { name: 'x' } });
	const list = [r('now', [1990, null]), r('none', undefined), r('old', [-800, 600]), r('mid', [1473, 1800])];
	assert.deepEqual(sortRows(list, { by: 'years', up: true }).map((x) => x.s.id), ['old', 'mid', 'now', 'none']);
	assert.deepEqual(sortRows(list, { by: 'years', up: false }).map((x) => x.s.id), ['now', 'mid', 'old', 'none']);
	assert.deepEqual(nextSort(null, 'years'), { by: 'years', up: true });
});
