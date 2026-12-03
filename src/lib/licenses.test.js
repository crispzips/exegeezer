import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareAlikeOf, textLicense, bringingIn } from './licenses.js';

const by = (/** @type {string} */ license) => ({ source: 'X', title: license, license });

test('ShareAlike licences are read from names and addresses', () => {
	assert.equal(shareAlikeOf(by('CC BY-SA 4.0'))?.id, 'by-sa');
	assert.equal(shareAlikeOf(by('CC-BY-SA 3.0'))?.id, 'by-sa');
	assert.equal(shareAlikeOf(by('https://creativecommons.org/licenses/by-sa/2.5/'))?.id, 'by-sa');
	assert.equal(shareAlikeOf(by('Creative Commons Attribution-ShareAlike 3.0 Unported'))?.id, 'by-sa');
	assert.equal(shareAlikeOf(by('https://creativecommons.org/licenses/by-nc-sa/4.0'))?.id, 'by-nc-sa');
	assert.equal(shareAlikeOf(by('Attribution-NonCommercial-ShareAlike 4.0'))?.id, 'by-nc-sa');
});

test('other licences, and public-domain works, carry nothing on', () => {
	for (const l of ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0', 'CC BY-NC 4.0', 'CC0', '', 'Public domain texts; transcriptions are CC BY-SA 4.0']) {
		assert.equal(shareAlikeOf(by(l)), null, l);
	}
	assert.equal(shareAlikeOf(null), null);
});

test('a text takes the 4.0 version of the ShareAlike licence it holds', () => {
	const t = textLicense([by('CC BY 4.0'), by('CC BY-SA 3.0')]);
	assert.equal(t.license?.name, 'CC BY-SA 4.0');
	assert.equal(t.works.length, 1);
	assert.equal(textLicense([]).license, null);
});

test('both ShareAlike licences in one text conflict', () => {
	assert.equal(textLicense([by('CC BY-SA 4.0'), by('CC BY-NC-SA 4.0')]).conflict, true);
	assert.equal(bringingIn([by('CC BY-SA 4.0')], [by('CC BY-NC-SA 4.0')]).conflict, true);
});

test('the user is told only when the text newly takes a licence', () => {
	assert.equal(bringingIn([], [by('CC BY-SA 4.0')]).newly, true);
	assert.equal(bringingIn([by('CC BY-SA 3.0')], [by('CC BY-SA 4.0')]).newly, false);
	assert.equal(bringingIn([], [by('CC BY 4.0')]).newly, false);
	assert.equal(bringingIn([by('CC BY-SA 4.0')], []).license?.id, 'by-sa');
});
