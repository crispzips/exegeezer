import test from 'node:test';
import assert from 'node:assert/strict';
import { onlyCharacters } from './characterFilter.js';

const list = [{ id: 'act1', level: 1 }, { id: 's1', level: 2 }, { id: 'a', characterId: 'x' }, { id: 's2', level: 2 }, { id: 'b', characterId: 'y' }, { id: 'sd' }, { id: 'act2', level: 1 }, { id: 'c', characterId: 'x' }];
const ids = (only) => onlyCharacters(list, only).map((p) => p.id);

test('only the chosen speakers, under their headings', () => {
	assert.deepEqual(ids(['x']), ['act1', 's1', 'a', 'act2', 'c']);
	assert.deepEqual(ids(['y']), ['act1', 's2', 'b']);
	assert.deepEqual(ids(['x', 'y']), ['act1', 's1', 'a', 's2', 'b', 'act2', 'c']);
});

test('no one chosen is everything', () => assert.equal(onlyCharacters(list, []), list));
