import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseRow, plain, readAuthor, readAuthors, yearsOf } from './eebo-rows.js';
import { toMarkdown, readHeader } from './eebo-tei.js';

test('the index is read with its quoted commas, quotes and line breaks', () => {
	assert.deepEqual(parseCsv('"a","b, ""c""\nd","",134\r\ne,f,g,\n'), [
		['a', 'b, "c"\nd', '', '134'],
		['e', 'f', 'g', '']
	]);
});

test('a row keeps its whole title and both numbers; Evans and ECCO rows are kept', () => {
	const title = `The brides ornaments ${'viz. fiue meditations '.repeat(40)}`.trim();
	const row = ['A00002', '99850634', '15849', 'STC 1000.5; ESTC S115415', 'Restricted', 'Aylett, Robert, 1583-1655?', '1625', title, '', '134'];
	const book = parseRow(row);
	assert.equal(book?.title, title);
	assert.equal(book?.stc, 'STC 1000.5; ESTC S115415');
	assert.equal(book?.eebo, '99850634');
	assert.ok(book?.haystack.includes('99850634'));
	assert.equal(parseRow(['N00001', ...row.slice(1)])?.id, 'N00001');
	assert.equal(parseRow(['K000123.000', ...row.slice(1)])?.id, 'K000123.000');
	assert.equal(parseRow(['X00001', ...row.slice(1)]), null);
});

test('early spellings are found by modern ones', () => {
	assert.ok(plain('The duty of VViues').includes(plain('wives')));
	assert.ok(plain('Iohn his loue').includes(plain('John his love')));
	assert.equal(plain('Paradiſe'), 'paradise');
});

test('authors as catalogued become names and years', () => {
	assert.deepEqual(readAuthor('Aylett, Robert, 1583-1655?'), { name: 'Robert Aylett', years: 'lived:1583..1655' });
	assert.deepEqual(readAuthor('Higden, Ranulf, d. 1364. Polycronicon. English. Selections.'), { name: 'Ranulf Higden', years: 'lived:????..1364' });
	assert.deepEqual(readAuthor('England and Wales. Privy Council.'), { name: 'England and Wales. Privy Council', years: '' });
	assert.deepEqual(readAuthor('Wood, William, fl. 1623, attributed name.'), { name: 'William Wood', years: 'flourished:1623..1623' });
	assert.equal(readAuthor('A., fl. 1593.').name, 'A.');
	assert.equal(readAuthor('Browne, Thomas, Sir, 1605-1682.').name, 'Thomas Browne');
	assert.deepEqual(readAuthor('Bilson, Thomas, 1546 or 7-1616.'), { name: 'Thomas Bilson', years: 'lived:1546..1616' });
	assert.deepEqual(readAuthor('Erondelle, Pierre, fl. 1586-1609.'), { name: 'Pierre Erondelle', years: 'flourished:1586..1609' });
	assert.deepEqual(readAuthor('Escalante, Bernardino de, 16th cent.'), { name: 'Bernardino de Escalante', years: 'flourished:15??..15??' });
	const bishop = 'Church of England. Diocese of London. Bishop (1539-1549, 1553-1559 : Bonner)';
	assert.deepEqual(readAuthor(bishop), { name: bishop, years: '' });
	assert.deepEqual(
		readAuthors('Patrick, Simon, 1626-1707.; Sherlock, William, 1641?-1707.').map((a) => a.name),
		['Simon Patrick', 'William Sherlock']
	);
});

const TEI = `<TEI xmlns="http://www.tei-c.org/ns/1.0"><teiHeader><fileDesc><titleStmt><title>A book.</title></titleStmt>
<publicationStmt><availability><p><ref target="https://creativecommons.org/publicdomain/zero/1.0/">CC0</ref></p></availability></publicationStmt>
<sourceDesc><biblFull><publicationStmt><publisher>Printed by W. Stansby,</publisher><pubPlace>London :</pubPlace><date>1625.</date></publicationStmt></biblFull></sourceDesc></fileDesc>
<profileDesc><langUsage><language ident="eng">eng</language></langUsage></profileDesc></teiHeader>
<text><body>
<div type="title_page"><pb facs="tcp:1:1"/><p>THE BOOKE, <hi>Viz.</hi> one.</p></div>
<div type="poem" n="2">
   <head>TO THE HONOVRA<g ref="char:EOLhyphen"/>BLE</head>
   <lg><l><seg rend="decorInit">T</seg>O me,</l><l>the co<g ref="char:cmbAbbrStroke">̄</g>mon<note place="margin">Math. <hi>16.</hi></note> wor<g ref="char:EOLunhyphen"/>
      <gap reason="illegible" extent="1 letter">
         <desc>•</desc>
      </gap>s</l></lg>
   <p>vſ<expan>
         <am>
            <g ref="char:abque"/>
         </am>
         <ex>que</ex>
      </expan> y<hi rend="sup">e</hi> end.</p>
   <gap reason="duplicate" extent="1 page"><desc>〈1 page duplicate〉</desc></gap>
</div>
</body></text></TEI>`;

test('a book becomes headings and paragraphs, with its notes at the end', () => {
	const { body, notes, unread } = toMarkdown(TEI);
	assert.equal(notes, 1);
	assert.equal(unread, true);
	assert.equal(body, ['# Title page', 'THE BOOKE, *Viz.* one.', '# TO THE HONOVRABLE', 'TO me,', 'the co\u0304mon [1] wor•s', 'vſque ye end.', '# Notes', '[1] Math. *16.*'].join('\n\n').normalize('NFC'));
});

test('numbered lines stay one paragraph each, with no backslash where they are read', async () => {
	const { body } = toMarkdown('<text><body><list><item>1. Knowledge.</item><item>2. Zeale.</item></list></body></text>');
	assert.equal(body, '1\\. Knowledge.\n\n2\\. Zeale.');
	const { splitParagraphs } = await import('../../utilities/splitParagraphs.js');
	assert.equal(splitParagraphs(body, true).length, 2);
});

test('the header says whether the transcription is free, and where the book was printed', () => {
	assert.deepEqual(readHeader(TEI), { cc0: true, title: 'A book.', printed: 'London : Printed by W. Stansby, 1625.', date: '1625.', languages: ['eng'] });
	assert.equal(readHeader(TEI.replace('publicdomain/zero', 'licenses/by')).cc0, false);
});

test('an index date is read as the years it covers', () => {
	assert.deepEqual(yearsOf('1625'), { from: 1625, to: 1625 });
	assert.deepEqual(yearsOf('1500-1599?'), { from: 1500, to: 1599 });
	assert.deepEqual(yearsOf('1uuu-1672?', 1839), { from: 1672, to: 1672 });
	assert.deepEqual(yearsOf('1690-1998?', 1839), { from: 1690, to: 1690 });
	assert.deepEqual(yearsOf('1690-1998?'), { from: 1690, to: 1998 });
	assert.deepEqual(yearsOf('16uu'), { from: 1600, to: 1699 });
	assert.deepEqual(yearsOf('179-?'), { from: 1790, to: 1799 });
	assert.deepEqual(yearsOf('1695 [1696]'), { from: 1695, to: 1696 });
	assert.equal(yearsOf(''), null);
});
