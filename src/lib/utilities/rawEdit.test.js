// npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdownOf, jsonOf, itemsFromMarkdown, itemsFromJson } from './rawEdit.js';

const old = [
	{ id: 'a', text: '# One', level: 1, frontmatter: true },
	{ id: 'b', text: 'First', level: 0 },
	{ id: 'd', text: '## Two', level: 2 },
	{ id: 'c', text: 'Second', level: 0, title: 'Note' }
];
/** @param {any} read */
const ok = (read) => (assert.ok(!('error' in read), read.error), read.items);
/** @param {any} read */
const bad = (read) => (assert.ok('error' in read, 'should not read'), /** @type {string} */ (read.error));

test('Markdown read back from its own source is the same items', () => {
	const items = ok(itemsFromMarkdown(markdownOf(old), old));
	assert.deepEqual(items.map((p) => [p.id, p.text, p.level, p.frontmatter, p.title]), [['a', '# One', 1, true, undefined], ['b', 'First', 0, false, undefined], ['d', '## Two', 2, false, undefined], ['c', 'Second', 0, false, 'Note']]);
});

test('a reworded paragraph keeps its id; a new one gets its own', () => {
	const items = ok(itemsFromMarkdown('# One\n\nFirst, reworded\n\n## Two\n\nSecond\n\nThird', old));
	assert.deepEqual(items.slice(0, 4).map((p) => p.id), ['a', 'b', 'd', 'c']);
	assert.ok(!['a', 'b', 'c', 'd'].includes(items[4].id));
});

test('JSON is a hierarchy, with no ids or matter flags', () => {
	assert.deepEqual(JSON.parse(jsonOf(old)), [{ title: 'One', children: [{ text: 'First' }, { title: 'Two', children: [{ text: 'Second', title: 'Note' }] }] }]);
});

test('a section that is not as deep as its level says shows its level', () => {
	assert.deepEqual(JSON.parse(jsonOf([{ id: 'x', text: '## Alone', level: 2 }])), [{ level: 2, title: 'Alone', children: [] }]);
});

test('JSON read back from its own source is the same items, ids and matter kept', () => {
	const items = ok(itemsFromJson(jsonOf(old), old));
	assert.deepEqual(items.map((p) => [p.id, p.text, p.level, p.frontmatter, p.title]), [['a', '# One', 1, true, undefined], ['b', 'First', 0, false, undefined], ['d', '## Two', 2, false, undefined], ['c', 'Second', 0, false, 'Note']]);
});

test('JSON edited: a new paragraph and a removed title', () => {
	const items = ok(itemsFromJson('[{"title":"One","children":[{"text":"First"},{"text":"New"},{"title":"Two","children":[{"text":"Second"}]}]}]', old));
	assert.deepEqual(items.map((p) => p.text), ['# One', 'First', 'New', '## Two', 'Second']);
	assert.equal(items[4].title, undefined);
	assert.equal(items[0].id, 'a');
});

test('JSON that is not a text says what is wrong', () => {
	assert.ok(bad(itemsFromJson('{', old)));
	assert.match(bad(itemsFromJson('{}', old)), /list/);
	assert.match(bad(itemsFromJson('[{"text":"x","id":"q"}]', old)), /"id" isn't something a paragraph has/);
	assert.match(bad(itemsFromJson('[{"title":"A","chldren":[]}]', old)), /"chldren"/);
	assert.match(bad(itemsFromJson('[{"title":"A","level":2,"children":[{"title":"B","level":2,"children":[]}]}]', old)), /below it/);
	assert.match(bad(itemsFromJson('[{"title":"","children":[]}]', old)), /"title"/);
});

test('a paragraph with line breaks survives being written out and read back', () => {
	const old = [{ id: 'a', text: 'one\ntwo', level: 0 }];
	const read = itemsFromMarkdown(markdownOf(old), old);
	assert.ok('items' in read);
	assert.deepEqual(read.items.map((p) => p.text), ['one\ntwo']);
});
