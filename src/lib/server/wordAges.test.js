import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAdvanced } from './wordAges.js';

test('words learned late are looked up, plain ones and their forms are not', () => {
	for (const w of ['philology', 'theologians', 'exemplars', 'medieval philology']) assert.ok(isAdvanced(w), w);
	for (const w of ['king', 'windows', 'stumbling', 'provoked', 'printing press']) assert.ok(!isAdvanced(w), w);
});

test('a word the ratings do not have is looked up', () => {
	assert.ok(isAdvanced('erasmus'));
});
