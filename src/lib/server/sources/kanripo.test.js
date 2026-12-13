import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertFile, parseCategory, parseDates, toMarkdown } from './kanripo.js';

/** @param {string} d */
const f = (d) =>
	parseDates(d)
		.map((r) => `${r.kind}:${r.from}..${r.to}`)
		.join(',');

test('the catalogue’s dates become year ranges', () => {
	assert.equal(f('509 - 555'), 'lived:0509..0555');
	assert.equal(f('-507 - -400'), 'lived:-0507..-0400');
	assert.equal(f('fl. 611'), 'flourished:0611..0611');
	assert.equal(f('fl. 800 - 850'), 'flourished:0800..0850');
	assert.equal(f('d. 1123'), 'lived:????..1123');
	assert.equal(f('b. 1123'), 'lived:1123..????');
	assert.equal(f('r. 1162 - 1189'), 'reigned:1162..1189');
	assert.equal(f('15th cent'), 'lived:1401..1500');
	assert.equal(f('fl. 15th cent'), 'flourished:1401..1500');
});

test('a year not certain has its last digit unknown; no date, no range', () => {
	assert.equal(f('ca. 611 - ca. 650'), 'lived:061?..065?');
	assert.equal(f('1234? - 1300'), 'lived:123?..1300');
	assert.equal(f('?'), '');
	assert.equal(f(''), '');
	assert.equal(f('unknown'), '');
});

const CATEGORY = { id: 'KR3k', name: '類書類' };
const DIVISION = { id: 'KR3', name: '子部' };
const SAMPLE = `** KR3k ZB3k 類書類
*** KR3k0001 古今同姓名錄-梁-元帝
:PROPERTIES:
:KR_ID: KR3k0001
:EXTENT: 2 卷
:END:
**** 人物
***** 元帝
     :PROPERTIES:
     :DYNASTY:  梁
     :FUNCTION: 撰
     :DATES:    509 - 555
     :END:
**** 版本
***** WYG
***** 闕名
     :PROPERTIES:
     :FUNCTION: 撰
     :END:
*** KR3k0002 無名書--闕名
:PROPERTIES:
:KR_ID: KR3k0002
:CBETA_ID: T01n0001
:END:
`;

test('a catalogue entry has its authors with their years; witnesses and anonymous authors are not people', () => {
	const [a, b] = parseCategory(SAMPLE, CATEGORY, DIVISION);
	assert.deepEqual(a.people, ['元帝']);
	// 元帝 of Liang is an emperor named by his posthumous name alone: Wikidata's years replace the catalogue's (509 - 555)
	assert.deepEqual(a.authors, [
		{
			name: '元帝',
			dynasty: '梁',
			years: [
				{ kind: 'lived', from: '0508', to: '0555' },
				{ kind: 'reigned', from: '0552', to: '0555' }
			]
		}
	]);
	// the same name under another dynasty is not that emperor, so keeps the catalogue's own dates
	assert.deepEqual(
		parseCategory(
			SAMPLE.replace('-梁-', '-元-').replace(':DYNASTY:  梁', ':DYNASTY:  元'),
			CATEGORY,
			DIVISION
		)[0].authors[0].years,
		[{ kind: 'lived', from: '0509', to: '0555' }]
	);
	assert.equal(a.extent, '2 卷');
	assert.deepEqual(b.authors, []);
	assert.equal(b.cbeta, 'T01n0001');
});

test('a chapter file loses its page marks, comments and line ends, and keeps headings, verse and paragraphs', () => {
	const raw = `# -*- mode: mandoku-view -*-
#+TITLE: 老子
<pb:KR5c0057_tls_001-1a>¶
** 1 第一章

道可道，¶
非恒道。¶

# src: LAO 1.1
#+BEGIN_VERSE
名可名，¶
非恒名。¶
#+END_VERSE
`;
	assert.deepEqual(convertFile(raw), [
		{ level: 2, text: '1 第一章' },
		{ level: 0, text: '道可道，非恒道。' },
		{ level: 0, text: '名可名，/ 非恒名。'.replace('，/', '， /') }
	]);
});

test('headings are renumbered 1, 2, 3; a file with none is given its label', () => {
	const md = toMarkdown([
		{ blocks: [{ level: 0, text: '前言' }], label: '序' },
		{
			blocks: [
				{ level: 2, text: '一' },
				{ level: 3, text: '甲' },
				{ level: 0, text: '正文' }
			],
			label: '卷一'
		}
	]);
	assert.equal(md, '# 序\n\n前言\n\n# 一\n\n## 甲\n\n正文');
});

test('an emperor named by his temple name is told apart by dynasty, with his life and reign', async () => {
	const { emperorYears } = await import('./kanripo.js');
	/** @param {string} n @param {string} d */
	const f2 = (n, d) =>
		emperorYears(n, d)
			.map((r) => `${r.kind}:${r.from}..${r.to}`)
			.join(',');
	assert.equal(f2('元帝', '梁'), 'lived:0508..0555,reigned:0552..0555');
	assert.equal(f2('玄宗', '唐'), 'lived:0685..0762,reigned:0712..0756');
	assert.equal(f2('聖祖', '清'), 'lived:1654..1722,reigned:1661..1722');
	assert.equal(f2('元帝', '漢'), ''); // another 元帝: not in the table, so not dated by it
	assert.equal(f2('歐陽詢', '唐'), '');
});

import { blockOf, headwordsFor, passageId, passageOf } from './peiwen.js';

test('Peiwen yunfu: a phrase is filed under its last character', () => {
	const h = headwordsFor('河東');
	assert.equal(h[0].char, '東');
	assert.equal(h[0].rhyme, '一東韻');
	assert.deepEqual(headwordsFor('abc'), []);
	assert.equal(passageOf(passageId(h[0])), h[0]);
	assert.equal(passageOf('KR3k0059:'), null);
});

test('Peiwen yunfu: a block runs from its headword to the next', () => {
	const h = headwordsFor('東')[0];
	const file = '#+TITLE: x\n東(德紅切眷方也)¶\n　韻藻南東(詩)¶\n同(徒東切)¶\n　韻藻大同(易)¶';
	assert.equal(blockOf(file, h), '東(德紅切眷方也)¶\n　韻藻南東(詩)¶');
	assert.equal(blockOf('nothing here', h), null);
});

import {
	blockOf as passageBlock,
	isPassageId,
	passageOf as passageById,
	passagesFor
} from './compendia.js';

test('compendia: a Chinese word finds the passages headed by it, exact headings first', () => {
	const found = passagesFor('雨', 10);
	assert.ok(found.length > 0);
	assert.equal(
		found[0].heading.replace(/\(.*$/, '').replace(/[一二三四五六七八九十百]+$/, ''),
		'雨'
	);
	assert.deepEqual(passagesFor('rain', 10), []);
	assert.ok(isPassageId('KR3k0055:012:10'));
	assert.ok(!isPassageId('KR3k0055'));
	assert.equal(passageById('KR3k0055:012:10')?.book, 'KR3k0055');
});

test('compendia: a passage runs from its heading to the next', () => {
	const p = {
		book: 'KR3k0055',
		file: 12,
		line: 1,
		page: '',
		size: 0,
		part: '天部',
		heading: '雨一',
		next: 3,
		bookTitle: ''
	};
	const raw = 'x\n　　　雨一¶\n　増釋名曰雨羽也¶\n　　雨二¶\n　又曰¶';
	assert.equal(passageBlock(raw, p), '　　　雨一¶\n　増釋名曰雨羽也¶');
	assert.equal(passageBlock('nothing', p), null);
});
