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
			{ key: 'a.docx', size: 9 },
			{ key: 'b.zip', size: 9 }
		]),
		null
	);
	assert.equal(
		pickFile([
			{ key: 'a.txt', size: 0 },
			{ key: 'b.txt', size: 99_000_000 },
			{ key: 'c.pdf', size: 99_000_000 }
		]),
		null
	);
});

test('a PDF is picked only when the record has no Markdown, plain-text or HTML file, and may be larger than a text', () => {
	assert.equal(
		pickFile([
			{ key: 'a.pdf', size: 20_000_000 },
			{ key: 'b.txt', size: 10 }
		])?.key,
		'b.txt'
	);
	assert.equal(pickFile([{ key: 'A.PDF', size: 20_000_000 }])?.key, 'A.PDF');
	assert.equal(
		pickFile([
			{ key: 'a.pdf', size: 5 },
			{ key: 'b.pdf', size: 50 }
		])?.key,
		'b.pdf'
	);
});
