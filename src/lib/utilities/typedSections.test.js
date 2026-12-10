import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSection, setSectionType, clearMatterTypes, inMatter, isTopLevel } from './typedSections.js';

const h = (id, level, extra = {}) => ({ id, text: `${'#'.repeat(level)} ${id}`, level, ...extra });
const p = (id) => ({ id, text: id, level: 0 });
const base = () => [h('front', 1, { frontmatter: true }), h('fs', 2), p('x'), h('ch1', 1), p('a'), h('s1', 2), p('b'), h('ch2', 1), p('c'), h('back', 1, { backmatter: true }), h('bs', 2)];

test('inside matter means flagged or within a flagged section', () => {
	const l = base();
	for (const id of ['front', 'fs', 'back', 'bs']) assert.equal(inMatter(l, id), true, id);
	for (const id of ['ch1', 's1', 'ch2']) assert.equal(inMatter(l, id), false, id);
	assert.equal(isTopLevel(l, 's1'), false);
});

test('a type is not tied to front or back: any matter type goes on any matter section', () => {
	let l = setSectionType(base(), 'front', 'bibliography');
	assert.equal(l[0].sectionType, 'bibliography');
	l = setSectionType(l, 'bs', 'abstract');
	assert.equal(l.find((x) => x.id === 'bs').sectionType, 'abstract');
	assert.equal(l[0].frontmatter, true, 'and the flags stay as they were');
});

test('matter types stay out of the text; text types go anywhere; none takes it off', () => {
	const l = base();
	assert.equal(setSectionType(l, 'ch1', 'abstract'), l);
	assert.equal(setSectionType(l, 'front', 'nonsense'), l);
	let m = setSectionType(l, 'ch1', 'argumentative');
	assert.equal(m.find((x) => x.id === 'ch1').sectionType, 'argumentative');
	m = setSectionType(m, 'fs', 'evidentiary');
	assert.equal(m.find((x) => x.id === 'fs').sectionType, 'evidentiary');
	m = setSectionType(m, 'ch1', null);
	assert.equal('sectionType' in m.find((x) => x.id === 'ch1'), false);
});

test('leaving matter takes the matter types off the section and what is in it', () => {
	let l = setSectionType(setSectionType(setSectionType(base(), 'front', 'preface'), 'fs', 'epigraph'), 'back', 'index');
	l = setSectionType(l, 'fs', 'epigraph');
	const out = clearMatterTypes(l, 'front');
	assert.equal('sectionType' in out[0], false);
	assert.equal('sectionType' in out[1], false);
	assert.equal(out.find((x) => x.id === 'back').sectionType, 'index');
});

test('new sections are titled "New section" and land by group', () => {
	let r = addSection(base(), 'front');
	const at = (res) => res.list.findIndex((x) => x.id === res.id);
	assert.equal(r.list[at(r)].text, '# New section');
	assert.equal(r.list[at(r)].frontmatter, true);
	assert.equal(r.list[at(r) - 1].id, 'x', 'after the front matter there is');
	r = addSection(base(), 'back');
	assert.equal(r.list.at(-1).id, r.id);
	assert.equal(r.list.at(-1).backmatter, true);
	r = addSection(base(), 'text');
	assert.equal(r.list[at(r) + 1].id, 'back', 'after the text, before the back matter');
	r = addSection(base(), 'text', 'ch1');
	assert.equal(r.list[at(r)].level, 2);
	assert.equal(r.list[at(r) + 1].id, 'ch2');
	assert.deepEqual(r.list.map((x) => x.originalIndex), r.list.map((_, i) => i));
});
