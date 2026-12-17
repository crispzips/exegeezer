import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPEN_SOURCES } from './catalog.js';
import LANGUAGES from './source-languages.json' with { type: 'json' };

test('every outside source has its languages baked in, and no others do', () => {
	assert.deepEqual(Object.keys(LANGUAGES).sort(), OPEN_SOURCES.map((s) => s.id).sort());
	for (const [id, list] of Object.entries(LANGUAGES)) assert.ok(list.length, id);
});
