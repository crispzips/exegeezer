import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorDetails, readableAuthor } from './gutenberg-authors.js';
import { authors, namesake, originalCredits } from '../importAuthors.js';

const EUTHYPHRO = 'Plato, 428? BCE-348? BCE; Jowett, Benjamin, 1817-1893 [Translator]';

test('authors read as given name, family name and dates', () => {
	assert.equal(readableAuthor('Austen, Jane, 1775-1817'), 'Jane Austen (1775–1817)');
	assert.equal(readableAuthor(EUTHYPHRO), 'Plato (428? BCE–348? BCE); Benjamin Jowett (1817–1893) [Translator]');
	assert.equal(readableAuthor('Augustus, Emperor of Rome, 64 BCE-14'), 'Augustus, Emperor of Rome (64 BCE–14)');
	assert.equal(readableAuthor('Nicolaus, of Damascus, 64? BCE-'), 'Nicolaus of Damascus (64? BCE–)');
	assert.equal(readableAuthor('Anonymous'), 'Anonymous');
});

test('dates become persona years, BCE negative and an unsure year ending in ?', () => {
	assert.equal(authorDetails(EUTHYPHRO).authorYears, 'lived:-042?..-034?');
	assert.equal(authorDetails('Duchess, 1855?-1897').authorYears, 'lived:185?..1897');
	assert.equal(authorDetails('Villani, Giovanni, -1348').authorYears, 'lived:????..1348');
	assert.equal(authorDetails('Adragna, Robert, 1943-').authorYears, 'lived:1943..????');
	assert.equal(authorDetails('Barber, James, active 1837-1839').authorYears, 'flourished:1837..1839');
	assert.equal(authorDetails('Ovid, 44 BCE-18?').authorYears, 'lived:-0044..001?');
});

test('a century is kept as its years with the last two unknown', () => {
	assert.deepEqual(authorDetails('Anelier, Guilhem, active 13th century'), { author: 'Guilhem Anelier', authorYears: 'flourished:12??..12??', others: '' });
	assert.equal(authorDetails('Gómez de Tapia, Luis, 16th century').authorYears, 'lived:15??..15??');
	assert.equal(authorDetails('Liezi, active 4th century B.C.').authorYears, 'flourished:-03??..-03??');
	assert.equal(authorDetails('Liu, Hui, active 3rd century-4th century').authorYears, 'flourished:02??..03??');
});

test('a translator is not an author, and the author is named without dates', () => {
	const d = authorDetails(EUTHYPHRO);
	assert.equal(d.author, 'Plato');
	assert.equal(d.others, 'Benjamin Jowett (1817–1893) [Translator]');
	assert.deepEqual(authors([{ source: 'Project Gutenberg', ...d }]).map((a) => a.name), ['Plato']);
	assert.equal(authorDetails('Jowett, Benjamin, 1817-1893 [Translator]').author, '');
});

test('a dated author finds the persona of that name with no years, but not one with other years', () => {
	const [plato] = authors([{ source: 'Project Gutenberg', ...authorDetails(EUTHYPHRO) }]);
	const bare = { id: 'bare', yearRanges: [] };
	const other = { id: 'other', yearRanges: [{ kind: 'lived', from: '1600', to: '1650' }] };
	const same = { id: 'same', yearRanges: plato.years };
	assert.equal(namesake([other, bare], plato.years), bare);
	assert.equal(namesake([bare, same], plato.years), same);
	assert.equal(namesake([other], plato.years), undefined);
	assert.equal(namesake([other], []), undefined);
});

test('original editors, compilers and translators are credited apart from authors, with their years', () => {
	const d = authorDetails(`${EUTHYPHRO}; Smith, Ann [Editor]; Lang, Andrew, 1844-1912 [Compiler]; Doe, John [Illustrator]; Roe, Jane [Author of introduction, etc.]; Poe, Max [Commentator]; Low, Sue [Annotator]; Nil, Ned [Contributor]`);
	assert.equal(d.originalTranslator, 'Benjamin Jowett');
	assert.equal(d.originalTranslatorYears, 'lived:1817..1893');
	assert.equal(d.originalEditor, 'Ann Smith');
	assert.equal(d.originalEditorYears, undefined);
	const credits = originalCredits([{ source: 'Project Gutenberg', ...d }]);
	assert.deepEqual(credits.map((c) => [c.role, c.people.map((p) => p.name)]), [
		['original_editor', ['Ann Smith']],
		['original_compiler', ['Andrew Lang']],
		['original_translator', ['Benjamin Jowett']],
		['original_illustrator', ['John Doe']],
		['original_introduction_writer', ['Jane Roe']],
		['original_commentator', ['Max Poe']],
		['original_annotator', ['Sue Low']]
	]);
	assert.deepEqual(originalCredits([{ source: 'Somewhere else', originalEditor: 'Nobody' }]), []);
});
