import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAttribute, checkValue, wholeNumber } from './attributes.js';

test('whole numbers', () => {
	assert.equal(wholeNumber(' 14 '), 14);
	assert.equal(wholeNumber(''), null);
	assert.equal(wholeNumber('-2'), -2);
	assert.equal(wholeNumber('1.5'), undefined);
	assert.equal(wholeNumber('abc'), undefined);
});

test('an attribute needs a name and a kind, and its limits must order', () => {
	assert.ok('error' in checkAttribute({ name: ' ', kind: 'fixed' }));
	assert.ok('error' in checkAttribute({ name: 'Strength', kind: 'nope' }));
	assert.ok('error' in checkAttribute({ name: 'Strength', kind: 'fixed', minimum: '5', maximum: '1' }));
	const ok = checkAttribute({ name: ' Strength ', description: '', kind: 'fixed', minimum: '1', maximum: '30' });
	assert.deepEqual('value' in ok && ok.value, { name: 'Strength', description: null, kind: 'fixed', minimum: 1, maximum: 30 });
});

test('limits are dropped from kinds that are not numbers', () => {
	const ok = checkAttribute({ name: 'Proficient', kind: 'binary', minimum: '1', maximum: '2' });
	assert.deepEqual('value' in ok && [ok.value.minimum, ok.value.maximum], [null, null]);
});

test('values are kept within the attribute limits', () => {
	const strength = { kind: 'fixed', minimum: 1, maximum: 30 };
	assert.ok('error' in checkValue(strength, { number: '31' }));
	assert.ok('error' in checkValue(strength, { number: '0' }));
	assert.deepEqual('value' in checkValue(strength, { number: '14' }) && checkValue(strength, { number: '14' }).value.number, 14);
	const health = { kind: 'variable', minimum: 0, maximum: 20 };
	assert.ok('error' in checkValue(health, { number: '9', maximum: '8' }));
	assert.ok('error' in checkValue(health, { number: '5', maximum: '21' }));
	assert.ok('value' in checkValue(health, { number: '5', maximum: '8' }));
});

test('binary and free-form values', () => {
	assert.equal('value' in checkValue({ kind: 'binary', minimum: null, maximum: null }, { flag: '1' }) && checkValue({ kind: 'binary', minimum: null, maximum: null }, { flag: '1' }).value.flag, true);
	const t = checkValue({ kind: 'text', minimum: null, maximum: null }, { text: '  High Concept  ' });
	assert.equal('value' in t && t.value.text, 'High Concept');
});
