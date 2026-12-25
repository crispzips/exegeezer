import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listParagraphs, parseIndex, parseTerms, withoutLocators } from './bookIndex.js';
import { parseQuery, fold } from './finder.js';

const entries = (/** @type {string} */ s) => parseIndex([s])[0].map((e) => [e.label, e.query]);
const finds = (/** @type {string} */ query, /** @type {string} */ text) => !!parseQuery(query).test?.(text, fold(text));

test('page numbers are taken off a term', () => {
	for (const s of ['virtue, 12', 'virtue, 12, 45–47, 102n3', 'virtue 12-14', 'virtue, xii, 4', 'virtue, 45ff.', 'virtue ..... 9', 'virtue, 3 passim.']) assert.equal(withoutLocators(s), 'virtue', s);
	assert.equal(withoutLocators('Louis XIV, 8'), 'Louis XIV');
	assert.equal(withoutLocators('Apollo 11, 45'), 'Apollo 11');
});

test('a term asks for itself and its plural; a name is turned round', () => {
	assert.deepEqual(entries('virtue, 12'), [['virtue', '"virtue" OR "virtues"']]);
	assert.deepEqual(entries('Kant, Immanuel, 3, 9'), [['Kant, Immanuel', '"Immanuel Kant" OR "Kant"']]);
	assert.ok(finds(entries('law, natural, 4')[0][1], 'On natural law.'));
});

test('"law, natural" is the phrase "natural law", on one line or as a sub-entry', () => {
	for (const s of ['law, natural, 4', 'law, 3\n  natural, 45', 'law, 3; natural, 45']) {
		const query = parseIndex([s])[0].at(-1)?.query ?? '';
		assert.equal(query, '"natural law" OR "natural laws"', s);
		assert.ok(!finds(query, 'The law of a natural man.'));
	}
	assert.equal(entries('law, 3\n  of nature, 4')[1][1], '"law of nature"');
});

test('a sub-entry that is a second thing, or falls under a name, needs both', () => {
	const custom = entries('law, 3\n  and custom, 45')[1][1];
	assert.ok(finds(custom, 'Custom makes law.'));
	assert.ok(!finds(custom, 'Custom alone.'));
	for (const s of ['Kant, Immanuel, 3\n  ethics, 45', 'duty, 2\nPlato, 3\n  ethics, 45']) assert.ok(finds(parseIndex([s])[0].at(-1)?.query ?? '', 'Ethics in Plato and Kant.'), s);
});

test('under a name, the surname and the sub-entry, in any order', () => {
	const [, ethics] = entries('Kant, Immanuel, 3\n  ethics, 45');
	assert.equal(ethics[1], '"Kant" "ethics"');
	assert.ok(finds(ethics[1], 'The ethics of Kant.'));
	assert.ok(finds(ethics[1], 'Kant on ethics.'));
});

test('entries run together or set apart by semicolons stay their own', () => {
	assert.deepEqual(entries('Plato, 4 Plotinus, 9; Proclus, 11').map((e) => e[0]), ['Plato', 'Plotinus', 'Proclus']);
	assert.deepEqual(parseIndex(['A', 'Aquinas, 2', 'B'])[1], [{ label: 'Aquinas', query: '"Aquinas"' }]);
});

test('"see" sends a term to another', () => {
	const found = entries('equity. See justice');
	assert.deepEqual(found.map((e) => e[0]), ['equity', 'justice']);
	assert.ok(finds(found[0][1], 'Of justice.'));
	assert.deepEqual(entries('mercy, 4; see also grace').map((e) => e[0]), ['mercy', 'grace']);
});

test('the lists are what is typed as one, or under a header that is', () => {
	const paragraphs = [{ id: 'a' }, { id: 'h', level: 2, sectionType: 'glossary' }, { id: 'b' }, { id: 'i', level: 2 }, { id: 'c' }];
	assert.deepEqual([...listParagraphs({ paragraphs })], [['b', 'glossary']]);
	assert.deepEqual([...listParagraphs({ sectionType: 'index', paragraphs }).values()], ['index', 'glossary', 'index']);
});

const terms = (/** @type {string} */ s, abbreviations = false) => parseTerms([s], abbreviations)[0].map((e) => e.label);

test('a glossary’s terms head their lines', () => {
	assert.deepEqual(terms('**Virtue** a habit.\nduty: what is owed\nnatural law — the law of reason\nEquity. Fairness in judgment.\n\nMaxim\n: a rule one acts on.'), ['Virtue', 'duty', 'natural law', 'Equity', 'Maxim']);
	assert.deepEqual(terms('| Term | Meaning |\n|---|---|\n| telos | end |'), ['telos']);
	assert.deepEqual(terms('This glossary lists the words used in the book, with their senses.\nK'), []);
});

test('an abbreviation is matched as written', () => {
	assert.deepEqual(terms('WHO World Health Organization\nU.S.\tUnited States\ncf. compare\nNorth Atlantic Treaty Organization (NATO)', true), ['WHO', 'U.S.', 'cf.', 'NATO']);
	const [who] = parseTerms(['WHO: World Health Organization'], true)[0];
	assert.ok(finds(who.query, 'The WHO met.'));
	assert.ok(!finds(who.query, 'Those who met.'));
	const [us] = parseTerms(['U.S.  United States'], true)[0];
	assert.ok(finds(us.query, 'In the U.S. today.'));
});

test('an abbreviation finds its unabridged form too', () => {
	for (const lines of [['WHO World Health Organization'], ['WHO: World Health Organization.'], ['| WHO | World Health Organization |'], ['WHO\n: World Health Organization'], ['WHO', 'World Health Organization'], ['World Health Organization (WHO)']]) {
		const [who] = parseTerms(lines, true).flat();
		assert.equal(who.label, 'WHO', lines.join());
		assert.ok(finds(who.query, 'The World Health Organization met.'), lines.join());
		assert.ok(finds(who.query, 'The WHO met.'), lines.join());
		assert.ok(!finds(who.query, 'Those who met.'), lines.join());
	}
	const [nato] = parseTerms(['NATO: an alliance formed in 1949'], false)[0];
	assert.ok(!finds(nato.query, 'An alliance formed in 1949.'));
});
