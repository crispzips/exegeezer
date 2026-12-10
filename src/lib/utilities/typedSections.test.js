import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSection, addSectionAround, addSectionAroundSections, bundleDangling, withSectionDetails, newSection, setSectionType, clearMatterTypes, inMatter, isTopLevel } from './typedSections.js';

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

test('a section made around paragraphs sits where they are; those left behind are bundled', () => {
	const l = [h('ch1', 1), p('a'), p('b'), p('c'), h('s1', 2), p('d')];
	const r = addSectionAround(l, ['b']);
	const bundle = r.list.find((x) => x.sectionType === 'paragraph-bundle');
	assert.deepEqual(r.list.map((x) => x.id), ['ch1', 'a', r.id, 'b', bundle.id, 'c', 's1', 'd']);
	assert.equal(r.list.find((x) => x.id === r.id).level, 2);
	assert.equal(bundle.level, 2);
	assert.equal(addSectionAround(l, ['ch1']), null);
	const none = addSectionAround([h('ch1', 1), p('a'), p('b')], ['b']);
	assert.equal(none.list.some((x) => x.sectionType === 'paragraph-bundle'), false, 'nothing left behind, no bundle');
});

test('dangling paragraphs are put in a bundle; taking some out leaves bundles before and after', () => {
	const l = [p('a'), p('b'), p('c'), p('d'), h('ch1', 1), p('e')];
	const b = bundleDangling(l);
	assert.equal(b[0].sectionType, 'paragraph-bundle');
	assert.equal(b[0].level, 1);
	const r = addSectionAround(l, ['b', 'c']);
	const bundles = r.list.filter((x) => x.sectionType === 'paragraph-bundle');
	assert.equal(bundles.length, 2);
	assert.deepEqual(r.list.map((x) => x.id), [bundles[0].id, 'a', r.id, 'b', 'c', bundles[1].id, 'd', 'ch1', 'e']);
	assert.equal(r.list.find((x) => x.id === r.id).level, 1, 'taken out of the bundle: its level');
	const head = addSectionAround(l, ['a']);
	assert.equal(head.list.filter((x) => x.sectionType === 'paragraph-bundle').length, 1, 'the emptied bundle goes');
	assert.equal(head.list[0].id, head.id);
});

test('a section made around sections holds them, a level down, where the first is', () => {
	const l = [h('ch1', 1), p('a'), h('ch2', 1), p('b'), h('s', 2), h('ch3', 1), p('c')];
	const r = addSectionAroundSections(l, ['ch1', 'ch2']);
	assert.deepEqual(r.list.map((x) => x.id), [r.id, 'ch1', 'a', 'ch2', 'b', 's', 'ch3', 'c']);
	assert.deepEqual(r.list.map((x) => x.level), [1, 2, 0, 2, 0, 3, 1, 0]);
	assert.equal(r.list[1].text, '## ch1');
	assert.equal(addSectionAroundSections(l, ['a']), null);
});

test('a paragraph bundle\'s header is left out of the reading view, its paragraphs stay', async () => {
	const { withoutMatter } = await import('./matter.js');
	const out = withoutMatter(bundleDangling([p('a'), h('ch1', 1), p('b')]));
	assert.deepEqual(out.map((x) => x.id).filter((id) => id.length < 5), ['a', 'ch1', 'b']);
	assert.equal(out.length, 3);
});

test('details from the form give the new section its title, type, essence and tags; matter types only inside matter', () => {
	let r = newSection(base(), { where: 'front' });
	let out = withSectionDetails(r.list, r.id, { title: '  Preface  ', type: 'preface', essence: 'why', tags: ['a'] });
	const s = out.find((x) => x.id === r.id);
	assert.equal(s.text, '# Preface');
	assert.equal(s.sectionType, 'preface');
	assert.equal(s.description, 'why');
	assert.deepEqual(s.tags, ['a']);
	r = newSection(base(), { where: 'text' });
	out = withSectionDetails(r.list, r.id, { title: '', type: 'preface' });
	assert.equal(out.find((x) => x.id === r.id).text, '# New section');
	assert.equal('sectionType' in out.find((x) => x.id === r.id), false, 'a matter type is refused outside matter');
});
