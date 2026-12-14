import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { withEnglish, textInEnglish, personaInEnglish } from './english.js';

describe('withEnglish', () => {
	it('adds the English in parentheses', () => assert.equal(withEnglish('Ἰλιάς', 'Iliad'), 'Ἰλιάς (Iliad)'));
	it('leaves a title with no English, or the same English, alone', () => {
		assert.equal(withEnglish('Hamlet', null), 'Hamlet');
		assert.equal(withEnglish('Hamlet', 'Hamlet'), 'Hamlet');
	});
});

describe('textInEnglish', () => {
	it('englishes the title, the authors and the text commented on', () => {
		const t = textInEnglish({ title: 'Ἰλιάς', titleEnglish: 'Iliad', author: 'Ὅμηρος', authors: ['Ὅμηρος', 'Smith'], authorsEnglish: ['Homer', null], referent: { title: 'Ὀδύσσεια', titleEnglish: 'Odyssey' } });
		assert.equal(t.title, 'Ἰλιάς (Iliad)');
		assert.deepEqual(t.authors, ['Ὅμηρος (Homer)', 'Smith']);
		assert.equal(t.author, 'Ὅμηρος (Homer), Smith');
		assert.equal(t.referent?.title, 'Ὀδύσσεια (Odyssey)');
	});
	it('keeps a missing author and a private referent title as they are', () => {
		const t = textInEnglish({ title: 'A', author: null, authors: [], referent: { title: null } });
		assert.equal(t.author, null);
		assert.equal(t.referent?.title, null);
	});
});

describe('personaInEnglish', () => {
	it('englishes the name and the titles', () => {
		const p = personaInEnglish({ name: 'Ὅμηρος', nameEnglish: 'Homer', texts: [{ title: 'Ἰλιάς', titleEnglish: 'Iliad' }] });
		assert.equal(p.name, 'Ὅμηρος (Homer)');
		assert.equal(p.texts[0].title, 'Ἰλιάς (Iliad)');
	});
});
