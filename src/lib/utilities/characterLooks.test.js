import test from 'node:test';
import assert from 'node:assert/strict';
import { characterLooks, parseLook } from './characterLooks.js';

test('what is set wins over the default', () => {
	const looks = characterLooks([{ id: 'a', name: 'Luce', speeches: 1, color: '#ffffff', initials: 'N' }, { id: 'b', name: 'Duke', speeches: 2 }]);
	assert.deepEqual([looks.get('a')?.background, looks.get('a')?.ink, looks.get('a')?.initials], ['#ffffff', '#000000', 'N']);
	assert.equal(looks.get('b')?.initials, 'D');
});

test('only web pictures, known colours and short initials are accepted', () => {
	assert.deepEqual(parseLook({ image: ' ', color: 'red', initials: null }), { image: null, color: 'red', initials: null });
	assert.equal(parseLook({ image: 'javascript:alert(1)' }), null);
	assert.equal(parseLook({ color: 'url(x)' }), null);
	assert.equal(parseLook({ initials: 'ABCDE' }), null);
});
