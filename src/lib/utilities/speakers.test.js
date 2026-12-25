import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { findSpeakers } from './speakers.js';

const paras = (/** @type {string[]} */ ...texts) => texts.map((text) => ({ text, level: text.startsWith('#') ? 1 : 0 }));
const names = (/** @type {{ speakers: { name: string }[] }} */ r) => r.speakers.map((s) => s.name);

describe('findSpeakers', () => {
	it('joins a name on its own to its speech, and fills out abbreviations', () => {
		const r = findSpeakers(paras('# Section 70', 'Men.', 'Socrates, tell me.', 'Soc.', 'Meno, I will.', 'Men.', 'Yes.', 'Soc.', 'Yes.', 'More of it, Meno, said Socrates.', 'Men.', 'Do, Socrates; Meno asks.', 'Soc.', 'Meno!'));
		assert.deepEqual(names(r), ['Meno', 'Socrates']);
		assert.deepEqual(r.paragraphs.map((p) => p.speaker), [undefined, 'men', 'soc', 'men', 'soc', 'soc', 'men', 'soc']);
		assert.equal(r.paragraphs[3].text, '**Men.** Yes.');
	});

	it('reads a name and colon', () => {
		const r = findSpeakers(paras('Alice: Hello.', 'Bob: Hi.', 'Note: nothing.', 'Alice: Bye.', 'Bob: Bye.'));
		assert.deepEqual(names(r), ['Alice', 'Bob']);
		assert.equal(r.paragraphs[0].text, '**Alice:** Hello.');
		assert.equal(r.paragraphs[2].speaker, undefined);
	});

	it('reads capitals, with a part that speaks once', () => {
		const r = findSpeakers(paras('HAMLET. A.', 'HORATIO. B.', 'HAMLET. C.', 'HORATIO. D.', 'OSRIC. E.'));
		assert.deepEqual(names(r), ['Hamlet', 'Horatio', 'Osric']);
	});

	it('leaves bold labels as they are', () => {
		const r = findSpeakers(paras('**DUKE** A.', '**EGEON** B.', '**DUKE** C.', '**EGEON** D.'));
		assert.deepEqual(r.paragraphs[0], { text: '**DUKE** A.', level: 0, speaker: 'duke' });
	});

	it('finds no one in prose', () => {
		const prose = paras('It was a day.', 'Note: this.', '"Hello," said Ann.', 'Yes.', 'The end.', 'Yes.', 'No.');
		assert.deepEqual(findSpeakers(prose), { paragraphs: prose, speakers: [] });
	});
});
