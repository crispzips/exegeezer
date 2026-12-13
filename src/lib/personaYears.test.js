import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatRanges, isYear, parseRanges, yearOf } from './personaYears.js';

test('a year is four digits or question marks, with a minus before the common era', () => {
	for (const y of ['0509', '1999', '15??', '????', '-0551', '-05??']) assert.ok(isYear(y), y);
	for (const y of ['509', '12345', '15?', '1999-01', '--551', '', null, 1999, '+0509']) assert.ok(!isYear(y), String(y));
});

test('years from numbers', () => {
	assert.equal(yearOf(509), '0509');
	assert.equal(yearOf(-551), '-0551');
	assert.equal(yearOf(0), null);
	assert.equal(yearOf(10000), null);
	assert.equal(yearOf(1.5), null);
});

test('ranges are read from a string and written back in a fixed order', () => {
	const r = parseRanges('reigned:0552..0555, lived:0509..0555');
	assert.deepEqual(r, [{ kind: 'reigned', from: '0552', to: '0555' }, { kind: 'lived', from: '0509', to: '0555' }]);
	assert.equal(formatRanges(r), 'lived:0509..0555,reigned:0552..0555');
	assert.equal(formatRanges(parseRanges('lived:0509..0555,reigned:0552..0555')), formatRanges(r));
});

test('invalid and repeated ranges are dropped, and no more than six are kept', () => {
	assert.deepEqual(parseRanges('born:0509..0555,lived:509..555,lived:0509..0555,lived:0509..0555'), [{ kind: 'lived', from: '0509', to: '0555' }]);
	assert.deepEqual(parseRanges(null), []);
	assert.deepEqual(parseRanges([{ kind: 'lived', from: '1', to: '2' }]), []);
	const many = Array.from({ length: 9 }, (_, i) => `lived:0${100 + i}..0${200 + i}`).join(',');
	assert.equal(parseRanges(many).length, 6);
});

test('a persona may have several ranges, even of one kind', () => {
	assert.equal(parseRanges('lived:-0551..-0479,flourished:-0500..-0500,flourished:-0480..-0470').length, 3);
});
