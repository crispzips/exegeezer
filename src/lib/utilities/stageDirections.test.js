import test from 'node:test';
import assert from 'node:assert/strict';
import { initialsOf, stageScript } from './stageDirections.js';

const cast = [
	{ id: 'as', name: 'Antipholus of Syracuse' },
	{ id: 'ae', name: 'Antipholus of Ephesus' },
	{ id: 'ds', name: 'Dromio of Syracuse' },
	{ id: 'de', name: 'Dromio of Ephesus' },
	{ id: 'ad', name: 'Adriana' },
	{ id: 'lu', name: 'Luce' }
];
const sd = (text) => ({ id: text, text: `*${text}*` });
const says = (id, text = 'Words.') => ({ id: id + text, text: `**SOMEONE** ${text}`, characterId: id });
const on = (paragraphs) => stageScript(paragraphs, cast).at(-1).onstage.sort();

test('entrances name everyone, settling shared names', () => {
	assert.deepEqual(on([sd('Enter Antipholus and Dromio of Syracuse.')]), ['as', 'ds']);
	assert.deepEqual(on([sd('Enter Antipholus of Ephesus, his man Dromio.')]), ['ae', 'de']);
	assert.deepEqual(on([sd('Enter Adriana, wife to Antipholus of Ephesus.')]), ['ad']);
	assert.deepEqual(on([sd('Enter Luce above, unseen by Antipholus of Ephesus and his company.')]), ['lu']);
});

test('exits by name, pronoun and exception', () => {
	const both = sd('Enter Antipholus and Dromio of Syracuse.');
	assert.deepEqual(on([both, sd('Dromio exits.')]), ['as']);
	assert.deepEqual(on([both, says('ds'), sd('He exits.')]), ['as']);
	assert.deepEqual(on([both, sd('All but Dromio of Syracuse exit.')]), ['ds']);
	assert.deepEqual(on([both, sd('They exit.')]), []);
	assert.deepEqual(on([both, sd('Antipholus of Syracuse remains.')]), ['as']);
});

test('an exit inside a speech waits for the line', () => {
	const slides = stageScript([says('ad', 'Farewell. *She exits.*'), says('lu')], cast);
	assert.deepEqual(slides[0].onstage, ['ad']);
	assert.deepEqual(slides[1].exit, ['ad']);
});

test('voices from offstage stay offstage', () => {
	assert.equal(stageScript([says('ds', '*, within* Who knocks?')], cast)[0].offstage, true);
	const called = stageScript([sd('From offstage, Luce speaks.'), says('lu')], cast)[1];
	assert.equal(called.offstage, true);
	assert.deepEqual(called.onstage, []);
});

test('a new scene clears the stage and the cast list is left out', () => {
	const slides = stageScript([{ id: 'h', text: '# Characters', level: 1 }, { id: 'c', text: 'Adriana' }, { id: 'h2', text: '# Act 1', level: 1 }, says('ad'), { id: 'h3', text: '# Act 2', level: 1 }, says('lu')], cast);
	assert.equal(slides.length, 2);
	assert.deepEqual(slides[1].onstage, ['lu']);
});

test('initials', () => {
	assert.equal(initialsOf(cast).get('ds'), 'DS');
	assert.equal(initialsOf([{ id: '1', name: 'Angelo' }, { id: '2', name: 'Adriana' }]).get('1'), 'An');
	assert.equal(initialsOf([{ id: '1', name: 'Luce' }, { id: '2', name: 'Luciana' }]).get('2'), 'Luci');
});

test('noises, strangers and repeated names move no one extra', () => {
	assert.equal(stageScript([says('ad', 'Hark. *A cry within.* Fly!')], cast)[0].offstage, false);
	assert.deepEqual(on([says('ad'), sd('Exit one to the Abbess.')]), ['ad']);
	assert.deepEqual(on([sd('Enter Antipholus and Dromio of Syracuse again, Antipholus wearing the chain.')]), ['as', 'ds']);
});
