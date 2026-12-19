// npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyChanges, diffItems, sameItems } from './itemChanges.js';
import { toItems } from '../monocle/items.js';

/** A repeatable source of random whole numbers below `n`. @param {number} seed */
function random(seed) {
	let a = seed;
	return (/** @type {number} */ n) => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return (((t ^ (t >>> 14)) >>> 0) % n);
	};
}

let made = 0;
/** @param {(n: number) => number} r */
function newItem(r) {
	const id = `item-${++made}`;
	if (!r(5)) return { id, text: `## Section ${id}`, level: 1 + r(6), frontmatter: !r(8), backmatter: !r(8) };
	return { id, text: `Paragraph ${id}`, level: 0, ...(r(4) ? {} : { title: `Title ${id}` }), ...(r(6) ? {} : { description: 'About it' }) };
}

/** One random edit of a list, as the page's editing does them. @param {any[]} list @param {(n: number) => number} r */
function edit(list, r) {
	const next = [...list];
	const at = () => r(next.length + 1);
	const run = () => 1 + r(r(4) ? 3 : 40);
	switch (r(9)) {
		case 0: next.splice(at(), 0, ...Array.from({ length: run() }, () => newItem(r))); break;
		case 1: next.splice(at(), run()); break;
		case 2: { const moved = next.splice(at(), run()); next.splice(at(), 0, ...moved); break; }
		case 3: if (next.length) { const i = r(next.length); next[i] = { ...next[i], text: `${next[i].text} edited ${r(100)}` }; } break;
		case 4: if (next.length) { const i = r(next.length); next[i] = { ...next[i], title: r(2) ? `T${r(9)}` : '', description: r(2) ? `D${r(9)}` : '', frontmatter: !next[i].frontmatter }; } break;
		case 5: if (next.length) { const i = r(next.length); next[i] = { ...next[i], level: r(7), backmatter: !next[i].backmatter }; } break;
		case 6: next.reverse(); break;
		case 7: for (let i = next.length - 1; i > 0; i--) { const j = r(i + 1); [next[i], next[j]] = [next[j], next[i]]; } break;
		case 8: if (r(10) === 0) next.length = 0; break;
	}
	return next;
}

test('applying the changes gives exactly the list a full save would send', () => {
	for (let seed = 1; seed <= 4000; seed++) {
		const r = random(seed);
		const base = toItems(Array.from({ length: r(60) }, () => newItem(r)));
		let list = base;
		for (let k = r(8); k >= 0; k--) list = edit(list, r);
		const next = toItems(list);
		// what travels is JSON
		const changes = JSON.parse(JSON.stringify(diffItems(base, next)));
		assert.deepStrictEqual(applyChanges(base, changes), next, `seed ${seed}`);
		assert.equal(sameItems(base, next), changes.put.length === 0 && changes.splices.length === 0, `seed ${seed}`);
	}
});

test('saves in a row, with undo, keep the two lists the same', () => {
	const r = random(99);
	let page = toItems(Array.from({ length: 200 }, () => newItem(r)));
	let stored = page;
	const past = [page];
	for (let k = 0; k < 1500; k++) {
		const next = r(4) ? toItems(edit(page, r)) : past[r(past.length)];
		stored = applyChanges(stored, JSON.parse(JSON.stringify(diffItems(page, next))));
		page = next;
		past.push(next);
		assert.deepStrictEqual(stored, next, `step ${k}`);
	}
});

test('a small edit of a very large text is small to send', () => {
	const r = random(7);
	const base = toItems(Array.from({ length: 30000 }, () => newItem(r)));
	const size = (/** @type {any[]} */ next) => JSON.stringify(diffItems(base, next)).length;
	assert.ok(size(base.map((p, i) => (i === 15000 ? { ...p, text: 'Changed' } : p))) < 600);
	assert.ok(size([newItem(r), ...base]) < 600, 'an insert at the top');
	assert.ok(size(base.slice(1)) < 100, 'a removal at the top');
	assert.ok(size([...base.slice(5000, 15000), ...base.slice(0, 5000), ...base.slice(15000)]) < 100, 'a big move');
	assert.ok(size([...base].reverse()) < 512 * 1024, 'the whole text turned round');
});

test('changes that do not fit are refused', () => {
	const base = toItems([{ id: 'a', text: 'A', level: 0 }, { id: 'b', text: 'B', level: 0 }]);
	const fresh = { id: 'c', text: 'C', level: 0 };
	const bad = [
		null,
		{},
		{ put: [], splices: [], count: 3 },
		{ put: [], splices: [[3, 0, []]], count: 2 },
		{ put: [], splices: [[0, 3, []]], count: 0 },
		{ put: [], splices: [[1, 1, []], [0, 1, []]], count: 0 },
		{ put: [], splices: [[0, 0, [[0, 1]]]], count: 3 }, // an item twice
		{ put: [], splices: [[0, 2, [[0, 2], [0, 2]]]], count: 4 },
		{ put: [], splices: [[0, 0, [[0, 1e9]]]], count: 1e9 },
		{ put: [], splices: [[0, 0, ['c']]], count: 3 }, // not sent
		{ put: [fresh], splices: [], count: 2 }, // sent and not used
		{ put: [fresh, fresh], splices: [[0, 0, ['c']]], count: 3 },
		{ put: [base[0]], splices: [[0, 0, ['a']]], count: 3 },
		{ put: [null], splices: [], count: 2 },
		{ put: [], splices: [[0, -1, []]], count: 2 },
		{ put: [], splices: [[0.5, 0, []]], count: 2 },
		{ put: [], splices: [[0, 0, [{}]]], count: 2 }
	];
	for (const changes of bad) assert.equal(applyChanges(base, changes), null, JSON.stringify(changes));
});

test('a paragraph keeps its speaker, a change of speaker is a change, and headers have none', () => {
	const a = [{ id: 'p', text: 'Words', level: 0 }, { id: 's', text: '# Act', level: 1, characterId: 'c1' }];
	const [p, s] = toItems(a);
	assert.equal(p.characterId, undefined);
	assert.equal(s.characterId, undefined);
	const voiced = toItems([{ ...a[0], characterId: 'c1' }, a[1]]);
	assert.equal(voiced[0].characterId, 'c1');
	assert.equal(sameItems(toItems(a), voiced), false);
	assert.equal(sameItems(voiced, toItems([{ ...a[0], characterId: 'c1' }, a[1]])), true);
	assert.equal(sameItems(voiced, toItems([{ ...a[0], characterId: 'c2' }, a[1]])), false);
});
