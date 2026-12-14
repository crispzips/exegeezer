import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertTei, readHeader, search } from './gretil.js';

/** @param {string} inner */
const tei = (inner) =>
	`<TEI><teiHeader><fileDesc><titleStmt><title>Test</title></titleStmt></fileDesc></teiHeader><text xml:lang="sa-Latn"><body>${inner}</body></text></TEI>`;

test('the lines of a verse are one paragraph, joined with a slash', () => {
	const { body } = convertTei(
		tei('<lg><l>a b</l>\n<l>c d //</l></lg>\n<lg><l>e f</l><l>g h //</l></lg>')
	);
	assert.equal(body, 'a b / c d //\n\ne f / g h //');
});

test('headings take their level from how deep the divs go; a heading that repeats the title goes', () => {
	const { body } = convertTei(
		tei(
			'<div><head>The Book</head><div type="a"><head>Part 1</head><p>one</p></div><div type="a"><head>Part 2</head><div><head>Chapter</head><p>two</p></div></div></div>'
		),
		'The Book'
	);
	assert.equal(body, '# Part 1\n\none\n\n# Part 2\n\n## Chapter\n\ntwo');
	assert.equal(convertTei(tei('<head>Title</head><p>text here</p>')).body, '# Title\n\ntext here');
});

test('notes, original forms and all but the first variant reading are left out', () => {
	const r = convertTei(
		tei(
			'<lg><l>sa<orig>̍</orig>m <app><rdg>eva</rdg><rdg wit="#M">eṣa</rdg></app> x</l></lg><note type="analysis"><lg><l>sam eva x</l></lg></note><p>y<note>12</note> z</p>'
		)
	);
	assert.equal(r.body, 'sam eva x\n\ny z');
	assert.equal(r.accents, true);
	assert.equal(convertTei(tei('<p>plain</p>')).accents, false);
});

test('a text set as one long paragraph of lines is cut at the line ends', () => {
	const line = `${'word '.repeat(60)}.`;
	const xml = tei(`<p>${Array.from({ length: 80 }, () => line).join('\n')}</p>`);
	const { body } = convertTei(xml);
	const parts = body.split('\n\n');
	assert.ok(parts.length > 3);
	assert.ok(parts.every((p) => p.length < 3200 && !p.includes('\u2028')));
	assert.equal(
		parts.join(' ').replace(/\s+/g, ' ').length,
		Array.from({ length: 80 }, () => line).join(' ').length
	);
});

test('the header gives the title, the edition, any notice beyond the standard one, and whether a licence is stated', () => {
	const xml = `<TEI><teiHeader><fileDesc><titleStmt><title>Ṛgveda-Saṃhitā</title></titleStmt>
	<publicationStmt><availability><licence target="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC</licence></availability></publicationStmt>
	<notesStmt><note type="legacyheader">Database copyright (C) Jun TAKASHIMA 2001
<lb/>% Any use for commercial purpose is prohibited
<lb/>Input by someone</note></notesStmt>
	<sourceDesc><bibl>A. Editor: Text. Bonn 1877</bibl></sourceDesc></fileDesc></teiHeader><text><body/></text></TEI>`;
	const h = readHeader(xml);
	assert.equal(h.title, 'Ṛgveda-Saṃhitā');
	assert.equal(h.edition, 'A. Editor: Text. Bonn 1877');
	assert.deepEqual(h.notices, [
		'Database copyright (C) Jun TAKASHIMA 2001',
		'Any use for commercial purpose is prohibited'
	]);
	assert.equal(h.licensed, true);
	assert.equal(readHeader(tei('<p>x</p>')).licensed, false);
});

test('search finds a text by its title, author or category without the diacritics', async () => {
	const meghaduta = await search('kalidasa meghaduta');
	assert.equal(meghaduta[0].id, 'sa_kAlidAsa-meghadUta');
	assert.equal(meghaduta[0].author, 'Kalidasa');
	assert.equal((await search('sa_manusmRti'))[0].id, 'sa_manusmRti');
	assert.ok((await search('upanisad')).length > 10);
	assert.ok((await search('Ṛgveda')).some((r) => r.id === 'sa_Rgveda-edAufrecht'));
	assert.deepEqual(await search('xyzzyqq'), []);
});

test('the Rāmāyaṇa’s sargas, marked only in the verse ids, become headings under their kāṇḍa', () => {
	const lg = (/** @type {string} */ id) => `<lg xml:id="R_${id}"><l>a${id}</l><l>b</l></lg>`;
	const xml = tei(
		`<div type="kāṇḍa" n="1">${lg('1.001.001')}${lg('1.001.002')}${lg('1.002.001')}</div><div type="kāṇḍa" n="2">${lg('2.001.001')}</div>`
	);
	assert.equal(
		convertTei(xml).body,
		'# Kāṇḍa 1: Bāla\n\n## Sarga 1\n\na1.001.001 / b\n\na1.001.002 / b\n\n## Sarga 2\n\na1.002.001 / b\n\n# Kāṇḍa 2: Ayodhyā\n\n## Sarga 1\n\na2.001.001 / b'
	);
});

test('a Rāmāyaṇa file with no kāṇḍa divisions gets them from the ids too', () => {
	const lg = (/** @type {string} */ id) => `<lg xml:id="Ram_${id}"><l>x${id}</l></lg>`;
	const { body } = convertTei(tei(`${lg('2,1.1')}${lg('2,1.2')}${lg('3,1.1')}`));
	assert.equal(body, '# Kāṇḍa 2: Ayodhyā\n\n## Sarga 1\n\nx2,1.1\n\nx2,1.2\n\n# Kāṇḍa 3: Araṇya\n\n## Sarga 1\n\nx3,1.1');
});
