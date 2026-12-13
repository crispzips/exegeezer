import test from 'node:test';
import assert from 'node:assert/strict';
import { englishFields, englishName, englishTitle, romanize, scriptOf } from './english.js';

/** steps that find nothing, or what is given */
const steps = (/** @type {{ label?: string | null, translation?: string | null }} */ { label = null, translation = null } = {}) => ({ wikidataLabel: async () => label, translateTitle: async () => translation });

test('scripts are told apart', () => {
	assert.equal(scriptOf('Meghadūta'), 'latin');
	assert.equal(scriptOf('老子'), 'han');
	assert.equal(scriptOf('الغزالي'), 'arabic');
	assert.equal(scriptOf('Ἰλιάς'), 'greek');
	assert.equal(scriptOf('מגילה'), 'hebrew');
	assert.equal(scriptOf('मेघदूत'), 'indic');
});

test('each script is romanized', () => {
	assert.equal(romanize('老子'), 'Lǎo Zǐ');
	assert.equal(romanize('मेघदूत'), 'meghadūta');
	assert.equal(romanize('Ἰλιάς'), 'Ilias');
	assert.equal(romanize('Plato'), 'Plato');
	assert.match(romanize('كتاب الأم'), /^[\x20-\x7eÀ-ɏʰ-˿Ḁ-ỿ-]+$/);
});

test('a title the source gives in English is provided; one in English already is original', async () => {
	assert.deepEqual(await englishTitle('老子', { language: 'Chinese', provided: 'Laozi' }, steps()), { text: 'Laozi', from: 'provided' });
	assert.deepEqual(await englishTitle('Iliad', { language: 'English' }, steps()), { text: 'Iliad', from: 'original' });
});

test('a title takes Wikidata, then translation, then romanization', async () => {
	assert.deepEqual(await englishTitle('老子', { language: 'Chinese' }, steps({ label: 'Tao Te Ching', translation: 'Laozi' })), { text: 'Tao Te Ching', from: 'wikidata' });
	assert.deepEqual(await englishTitle('老子', { language: 'Chinese' }, steps({ translation: 'Laozi' })), { text: 'Laozi', from: 'translation' });
	assert.deepEqual(await englishTitle('老子', { language: 'Chinese' }, steps()), { text: 'Lǎo Zǐ', from: 'romanization' });
});

test('a Latin-letter title of a text in another language is still looked up, and kept if nothing is found', async () => {
	assert.deepEqual(await englishTitle('Meghaduta', { language: 'Sanskrit' }, steps({ translation: 'The Cloud Messenger' })), { text: 'The Cloud Messenger', from: 'translation' });
	assert.deepEqual(await englishTitle('Meghaduta', { language: 'Sanskrit' }, steps()), { text: 'Meghaduta', from: 'original' });
});

test('a name in Latin letters is English; others take Wikidata, then romanization', async () => {
	assert.deepEqual(await englishName('Kalidasa', { language: 'Sanskrit' }, steps({ label: 'wrong' })), { text: 'Kalidasa', from: 'original' });
	assert.deepEqual(await englishName('孔子', { language: 'Chinese' }, steps({ label: 'Confucius' })), { text: 'Confucius', from: 'wikidata' });
	assert.deepEqual(await englishName('孔子', { language: 'Chinese' }, steps()), { text: 'Kǒng Zǐ', from: 'romanization' });
});

test('the fields come out parallel to the authors', async () => {
	const out = await englishFields({ title: '論語', author: '孔子;Kalidasa', authorYears: ';', language: 'Chinese' }, steps({ label: 'Confucius', translation: 'Analects' }));
	assert.equal(out.titleEnglish, 'Confucius');
	assert.equal(out.authorEnglish, 'Confucius;Kalidasa');
	assert.equal(out.authorEnglishFrom, 'wikidata;original');
	assert.deepEqual(await englishFields({}, steps()), {});
});
