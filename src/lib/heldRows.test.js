import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heldRows } from './heldRows.js';

const tag = (id, name) => ({ id, name, global: false });
const base = {
	exegeezer: 'ex',
	personaIds: ['p-plato'],
	texts: [
		{ id: 't1', title: 'Republic', type: 'original', authors: ['Plato'], userIds: ['ex'], tags: [tag('g1', 'Philosophy')], createdAt: '2026-01-01T00:00:00Z', productionStatus: 'published', visibility: 'public', year: -375 },
		{ id: 't2', title: 'Mine', type: 'original', authors: ['Ann'], userIds: ['u2'], tags: [], createdAt: '2026-01-02T00:00:00Z', productionStatus: 'draft', visibility: 'public' },
		{ id: 't3', title: 'Notes', type: 'commentary', authors: [], userIds: ['ex'], tags: [], createdAt: '2026-01-03T00:00:00Z', productionStatus: 'published', visibility: 'public', referent: { title: 'Republic' } }
	],
	personae: [
		{ id: 'p-plato', name: 'Plato', description: null, createdAt: '2026-01-01T00:00:00Z', tags: [], texts: [{}] },
		{ id: 'p-ann', name: 'Ann', description: 'x', createdAt: '2026-01-01T00:00:00Z', tags: [], texts: [] }
	],
	characters: [
		{ id: 'c1', name: 'Socrates', story: 'a talker', createdAt: '2026-01-01T00:00:00Z', tags: [], personae: [{ id: 'p-plato', name: 'Plato' }], texts: [{}, {}] },
		{ id: 'c2', name: 'Elf', story: null, createdAt: '2026-01-01T00:00:00Z', tags: [], personae: [{ id: 'p-ann', name: 'Ann' }], texts: [] }
	],
	globalTags: [{ id: 'g1', name: 'Philosophy', set: 'Thema' }, { id: 'g9', name: 'Unused', set: 'Thema' }],
	usedTags: [
		{ id: 'g1', name: 'Philosophy', textIds: ['t1', 't2'], commentaryIds: [], personaIds: [], characterIds: [] },
		{ id: 'g2', name: 'Fantasy', textIds: ['t2'], commentaryIds: [], personaIds: [], characterIds: ['c2'] }
	]
};

test('lists only what is The Exegeezer’s, a kind in each row', () => {
	const rows = heldRows(base);
	assert.deepEqual(rows.map((r) => r.key), ['text:t1', 'commentary:t3', 'persona:p-plato', 'character:c1', 'tag:g1', 'tag:g9']);
	assert.equal(rows.find((r) => r.kind === 'commentary')?.detail, 'on Republic');
	assert.equal(rows.find((r) => r.key === 'tag:g1')?.uses, 2);
	assert.equal(rows.find((r) => r.key === 'tag:g9')?.set, 'Thema');
	assert.equal(rows.find((r) => r.kind === 'character')?.uses, 2);
});

test('lists nothing before The Exegeezer has an account', () => {
	assert.deepEqual(heldRows({ ...base, exegeezer: null }), []);
});
