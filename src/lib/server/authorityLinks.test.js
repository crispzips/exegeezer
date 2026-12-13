import test from 'node:test';
import assert from 'node:assert/strict';
import { choose, searchNames, fold } from './authorityLinks.js';

/** @param {Partial<import('./authorityLinks.js').Candidate>} c */
const cand = (c) => ({ qid: 'Q1', label: 'X', matched: true, human: true, born: null, died: null, sitelinks: 1, viaf: null, orcid: null, ...c });
const lived = (/** @type {string} */ from, /** @type {string} */ to) => [{ kind: /** @type {const} */ ('lived'), from, to }];

test('fold ignores accents, case and transliteration marks', () => {
	assert.equal(fold('Aśvaghoṣa'), 'asvaghosa');
	assert.equal(fold('ʿAbd  al-Raḥmān'), 'abd al-rahman');
});

test('searchNames splits OpenITI names and adds the English form', () => {
	assert.deepEqual(searchNames('Ibn Hishām (ابن هشام)', 'Ibn Hishām'), [{ text: 'Ibn Hishām', lang: 'en' }, { text: 'ابن هشام', lang: 'ar' }]);
	assert.deepEqual(searchNames('老子', 'Laozi'), [{ text: '老子', lang: 'zh' }, { text: 'Laozi', lang: 'en' }]);
});

test('choose: the one person whose years fit', () => {
	const r = choose([cand({ qid: 'Q1', born: -428, died: -348 }), cand({ qid: 'Q2', born: 1850, died: 1920 })], lived('-0428', '-0348'));
	assert.equal(r.status, 'linked');
	assert.equal(r.status === 'linked' && r.candidate.qid, 'Q1');
});

test('choose: years known but nobody fits, or two fit, stays unlinked', () => {
	assert.equal(/** @type {any} */ (choose([cand({ born: 1850, died: 1920 })], lived('-0428', '-0348'))).reason, 'no-fit');
	assert.equal(/** @type {any} */ (choose([cand({ qid: 'Q1', born: -430, died: -350 }), cand({ qid: 'Q2', born: -420, died: -340 })], lived('-0428', '-0348'))).reason, 'ambiguous');
	// an item with no dates cannot be told from another of the name
	assert.equal(/** @type {any} */ (choose([cand({})], lived('-0428', '-0348'))).reason, 'no-fit');
});

test('choose: without years, the only person counts; a modern one or a non-human does not', () => {
	assert.equal(choose([cand({ qid: 'Q9' })], []).status, 'linked');
	assert.equal(/** @type {any} */ (choose([cand({ born: 1975 })], [])).reason, 'no-fit');
	assert.equal(/** @type {any} */ (choose([cand({ human: false })], [])).reason, 'none');
	assert.equal(/** @type {any} */ (choose([cand({ matched: false })], [])).reason, 'none');
});

test('choose: without years, two people of the name need one far better known', () => {
	assert.equal(choose([cand({ qid: 'Q1', sitelinks: 150 }), cand({ qid: 'Q2', sitelinks: 12 })], []).status, 'linked');
	assert.equal(/** @type {any} */ (choose([cand({ qid: 'Q1', sitelinks: 150 }), cand({ qid: 'Q2', sitelinks: 100 })], [])).reason, 'unknown-years');
	assert.equal(/** @type {any} */ (choose([cand({ qid: 'Q1', sitelinks: 10 }), cand({ qid: 'Q2', sitelinks: 1 })], [])).reason, 'unknown-years');
});
