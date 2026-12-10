import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SECTION_TYPES, typeOf, isParatext, typesOf } from './sectionTypes.js';

test('slugs are unique and the two kinds are filled', () => {
	assert.equal(new Set(SECTION_TYPES.map((t) => t.slug)).size, SECTION_TYPES.length);
	assert.equal(typesOf(true).length, 22);
	assert.equal(typesOf(false).length, 6);
});

test('types are not tied to front or back matter', () => {
	assert.equal(isParatext('abstract'), true);
	assert.equal(isParatext('bibliography'), true);
	assert.equal(isParatext('evidentiary'), false);
	assert.equal(typeOf('nope'), null);
	assert.equal(typeOf('list-of-abbreviations')?.label, 'List of Abbreviations');
});
