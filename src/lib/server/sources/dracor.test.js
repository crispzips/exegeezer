import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertPlay, nameDivisions } from './dracor-tei.js';
import { languageName, readHeader, search, languages } from './dracor.js';

/** @param {string} inner */
const tei = (inner) => `<TEI><teiHeader><fileDesc><titleStmt><title>Play</title></titleStmt></fileDesc></teiHeader><text><body>${inner}</body></text></TEI>`;

test('acts and scenes are headings, a speech is a paragraph with its speaker in bold, verse lines break within it', () => {
	const { body } = convertPlay(
		tei(
			'<div type="act" n="1"><head>ACT I</head><div type="scene" n="1"><head>Scene 1</head><stage>Enter A.</stage><sp who="#a"><speaker>A.</speaker><l>one</l><l>two</l></sp><sp who="#b"><speaker>B.</speaker><p>Prose.</p><p>More.</p></sp></div></div>'
		)
	);
	assert.equal(body, '# ACT I\n\n## Scene 1\n\nEnter A.\n\n**A.** one\\\ntwo\n\n**B.** Prose. More.');
});

test('a stage direction in a speech runs on in italics, with no space inside the marks', () => {
	const { body, stage } = convertPlay(tei('<sp><speaker> MERCHANT </speaker><stage> to Jeweler </stage><l>O, ’tis a worthy lord!</l></sp>'));
	assert.equal(body, '**MERCHANT** *to Jeweler* O, ’tis a worthy lord!');
	assert.equal(stage, true);
});

test('the cast list is a section of its own, a role parted from its description by a comma', () => {
	const { body } = convertPlay(tei('<castList><castItem><role>Nathan</role><roleDesc>a rich Jew</roleDesc></castItem><castItem><role>Daja,</role><roleDesc>a Christian</roleDesc></castItem></castList><div type="act"><head>Act</head></div>'));
	assert.equal(body, '# Characters\n\nNathan, a rich Jew\n\nDaja, a Christian\n\n# Act');
});

test('divisions with no heading, or an empty one, are headed by their numbers', () => {
	const named = nameDivisions('<div type="act" n="2"><head/><div type="scene"><sp/></div><div type="scene" n="2"></div></div>');
	assert.match(named, /<div type="act" n="2"><head>Act II<\/head>/);
	assert.match(named, /<head>Scene 1<\/head>/);
	assert.match(named, /<head>Scene 2<\/head>/);
});

test('notes, page marks, the header and a corrected error’s old reading are left out', () => {
	const { body } = convertPlay(tei('<pb n="3"/><sp><speaker>A.</speaker><p>Hello<note>a gloss</note> <choice><sic>wrold</sic><corr>world</corr></choice><lb/>!</p></sp>'));
	assert.equal(body, '**A.** Hello world !');
});

test('a play’s header gives its licence, its title and where it was typed from', () => {
	const h = readHeader('<TEI><teiHeader><fileDesc><titleStmt><title>Macbeth</title></titleStmt><publicationStmt><availability><licence target="http://creativecommons.org/licenses/by-nc/3.0/">Distributed under CC BY-NC 3.0</licence></availability></publicationStmt><sourceDesc><bibl>Folger</bibl></sourceDesc></fileDesc></teiHeader><text/></TEI>');
	assert.equal(h.title, 'Macbeth');
	assert.equal(h.licence, 'Distributed under CC BY-NC 3.0');
	assert.equal(h.licenceUrl, 'http://creativecommons.org/licenses/by-nc/3.0/');
	assert.equal(readHeader('<TEI><teiHeader><availability><licence> </licence></availability></teiHeader><text/></TEI>').licence, '');
});

test('DraCor’s language tags are named', () => {
	assert.equal(languageName('de'), 'German');
	assert.equal(languageName('fre'), 'French');
	assert.equal(languageName('greek'), 'Ancient Greek');
	assert.equal(languageName('da-no'), 'Danish');
});

test('the catalogue is searched by title, author, accent-free words, address or id, narrowed by language and years', async () => {
	const nathan = await search('nathan weise');
	assert.equal(nathan[0].id, 'ger/lessing-nathan-der-weise');
	assert.deepEqual(nathan[0].years, [1779, 1779]);
	assert.equal((await search('ger/lessing-nathan-der-weise'))[0].id, 'ger/lessing-nathan-der-weise');
	assert.equal((await search('ger000369'))[0].id, 'ger/lessing-nathan-der-weise');
	const moliere = await search('moliere tartuffe');
	assert.ok(moliere.some((r) => r.id === 'fre/moliere-tartuffe' && r.author === 'Molière'));
	assert.ok((await search('lessing', { language: 'French' })).length === 0);
	assert.ok((await search('lessing', { from: 1900 })).length === 0);
	assert.ok((await search('lessing', { from: 1700, to: 1800 })).length > 3);
	assert.ok((await languages()).some((l) => l.language === 'French' && l.texts > 1000));
});
