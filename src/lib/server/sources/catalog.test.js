import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPEN_SOURCES } from './catalog.js';

test('every open source has a short note, shorter than its full description', () => {
  for (const s of OPEN_SOURCES) {
    assert.ok(s.brief, s.id);
    assert.ok(s.brief.length <= 110, `${s.id}: ${s.brief.length}`);
    assert.ok(s.brief.length < s.description.length, s.id);
  }
});
