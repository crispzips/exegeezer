// npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rawNodes, outline } from './rawMap.js';
import { markdownOf, jsonOf } from './rawEdit.js';

const items = [
	{ id: 'a', text: 'Before', level: 0 },
	{ id: 'b', text: '# One', level: 1 },
	{ id: 'c', text: 'First', level: 0 },
	{ id: 'd', text: '## Two', level: 2 },
	{ id: 'e', text: '```\n# not a header\n\ncode\n```', level: 0 },
	{ id: 'f', text: '# Three', level: 1 }
];
/** @param {string} text @param {import('./rawMap.js').RawNode[]} nodes */
const shape = (text, nodes) => nodes.map((n) => [n.kind, n.title || text.slice(n.start, n.end).split('\n')[0]]);

test('Markdown: sections and paragraphs, a code block staying one paragraph', () => {
	const text = markdownOf(items);
	const nodes = rawNodes(text, 'md');
	assert.deepEqual(shape(text, nodes), [['paragraph', 'Before'], ['section', 'One'], ['paragraph', 'First'], ['section', 'Two'], ['paragraph', '```'], ['section', 'Three']]);
	const one = nodes[1];
	assert.equal(text.slice(one.start, one.end), '# One\n\nFirst\n\n## Two\n\n```\n# not a header\n\ncode\n```');
	assert.deepEqual(nodes[3].path, ['One', 'Two']);
});

test('JSON: the same sections and paragraphs, with levels by depth', () => {
	const text = jsonOf(items);
	const nodes = rawNodes(text, 'json');
	assert.deepEqual(nodes.map((n) => [n.kind, n.title, n.level]), [['paragraph', '', 0], ['section', 'One', 1], ['paragraph', '', 0], ['section', 'Two', 2], ['paragraph', '', 0], ['section', 'Three', 1]]);
	assert.equal(text[nodes[1].start], '{');
	assert.equal(text[nodes[1].end - 1], '}');
	assert.deepEqual(nodes[3].path, ['One', 'Two']);
});

test('JSON keeps up with typing that is not yet valid', () => {
	const nodes = rawNodes('[{"title":"A","children":[{"text":"x"},{"title":"B","children":[', 'json');
	assert.deepEqual(nodes.map((n) => n.kind), ['paragraph']);
});

test('the outline hangs each section from the one above it', () => {
	const { rows } = outline(rawNodes(markdownOf(items), 'md'));
	assert.deepEqual(rows.map((r) => [r.node.title, r.depth, r.parent]), [['One', 0, -1], ['Two', 1, 0], ['Three', 0, -1]]);
});
