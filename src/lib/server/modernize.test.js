import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modernize } from './modernize.js';

test('the long s and the macron', () => {
	assert.equal(modernize('Paradiſe'), 'Paradise');
	assert.equal(modernize('ſtand'), 'stand');
	assert.equal(modernize('cōmon'), 'comon');
});

test('u/v and i/j are read by the word list', () => {
	assert.equal(modernize('vnto vpon haue giue ouer euery'), 'unto upon have give over every');
	assert.equal(modernize('iudge ioy iust'), 'judge joy just');
	assert.equal(modernize('Iesus'), 'Jesus');
});

test('modern words and capitals are kept', () => {
	assert.equal(modernize('vow virtue Council of Trent'), 'vow virtue Council of Trent');
	assert.equal(modernize('Vnto'), 'Unto');
});

test('words the list does not have fall back on position', () => {
	assert.equal(modernize('vniuersall'), 'universall');
});

test('an old spelling Wiktionary gives is read as the word it is a spelling of', () => {
	assert.equal(modernize('councell'), 'council');
	assert.equal(modernize('Councell'), 'Council');
	assert.equal(modernize('ſpake'), 'spake');
});
