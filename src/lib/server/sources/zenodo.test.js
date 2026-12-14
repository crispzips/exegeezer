import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickFile } from './zenodo.js';

test('of a record’s files, a Markdown or plain-text file is picked before HTML, then the largest', () => {
	assert.equal(
		pickFile([
			{ key: 'a.pdf', size: 9 },
			{ key: 'b.html', size: 500 },
			{ key: 'c.txt', size: 10 },
			{ key: 'd.TXT', size: 40 }
		])?.key,
		'd.TXT'
	);
	assert.equal(
		pickFile([
			{ key: 'b.html', size: 500 },
			{ key: 'c.md', size: 10 }
		])?.key,
		'c.md'
	);
});

test('a record with no readable file, or only an empty or enormous one, has none picked', () => {
	assert.equal(
		pickFile([
			{ key: 'a.pdf', size: 9 },
			{ key: 'b.zip', size: 9 }
		]),
		null
	);
	assert.equal(
		pickFile([
			{ key: 'a.txt', size: 0 },
			{ key: 'b.txt', size: 99_000_000 }
		]),
		null
	);
});
