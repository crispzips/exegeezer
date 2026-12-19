import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openLocation, bNumber, toParagraphs } from './wellcome.js';

const loc = (/** @type {Record<string, any>} */ o = {}) => ({
	url: 'https://iiif.wellcomecollection.org/presentation/v2/b24756866',
	locationType: { id: 'iiif-presentation' },
	license: { id: 'pdm' },
	accessConditions: [{ status: { id: 'open' } }],
	...o
});

test('a work is offered when its manifest is open and freely licensed', () => {
	const found = openLocation({ items: [{ locations: [loc()] }] });
	assert.equal(found?.license, 'pdm');
	assert.equal(bNumber(found?.url ?? ''), 'b24756866');
});

test('a restricted, non-free or non-manifest location is not offered', () => {
	assert.equal(
		openLocation({
			items: [{ locations: [loc({ accessConditions: [{ status: { id: 'restricted' } }] })] }]
		}),
		null
	);
	assert.equal(
		openLocation({ items: [{ locations: [loc({ license: { id: 'cc-by-nc' } })] }] }),
		null
	);
	assert.equal(
		openLocation({ items: [{ locations: [loc({ locationType: { id: 'thumbnail-image' } })] }] }),
		null
	);
	assert.equal(openLocation({}), null);
});

test('a b-number may end in x', () => {
	assert.equal(
		bNumber('https://iiif.wellcomecollection.org/presentation/v3/b2475686X'),
		'b2475686x'
	);
	assert.equal(bNumber('https://example.org/nothing'), '');
});

test('one long run of OCR is cut into paragraphs at sentence ends, and hyphenated line ends are rejoined', () => {
	const sentence = 'The heart lies in the chest. ';
	const md = toParagraphs(`Anato- my ${sentence.repeat(200)}`, 300);
	const parts = md.split('\n\n');
	assert.ok(parts.length > 5);
	assert.match(parts[0], /^Anatomy The heart/);
	for (const p of parts.slice(0, -1)) assert.match(p, /chest\.$/);
	assert.ok(parts.every((p) => p.length < 400));
});
