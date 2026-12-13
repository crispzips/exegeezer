// Adds English names for Kanripo's divisions and categories to research/kanripo/toc.json, and writes research/kanripo/toc-en.md:
// the outline (division > category) with counts, each category with a few example titles. Titles themselves are not translated here.
import { readFile, writeFile } from 'node:fs/promises';

const EN = {
	KR1: 'Classics', KR1a: 'Changes (Yijing)', KR1b: 'Documents (Shujing)', KR1c: 'Odes (Shijing)', KR1d: 'Rites', KR1e: 'Spring and Autumn Annals',
	KR1f: 'Classic of Filial Piety', KR1g: 'General works on the Five Classics', KR1h: 'Four Books', KR1i: 'Music', KR1j: 'Philology (characters, glossaries, phonology)',
	KR2: 'History', KR2a: 'Standard histories', KR2b: 'Annals', KR2c: 'Topical histories', KR2d: 'Separate histories', KR2e: 'Miscellaneous histories',
	KR2f: 'Edicts and memorials', KR2g: 'Biographies', KR2h: 'Historical excerpts', KR2i: 'Records of regional states', KR2j: 'Seasonal observances (calendars)',
	KR2k: 'Geography', KR2l: 'Government offices', KR2m: 'Institutions and administration', KR2n: 'Bibliography and catalogues', KR2o: 'Historical criticism',
	KR3: 'Masters (philosophy and learning)', KR3a: 'Confucian', KR3b: 'Military', KR3c: 'Legalist', KR3d: 'Agriculture', KR3e: 'Medicine',
	KR3f: 'Astronomy and mathematics', KR3g: 'Divination and numerology', KR3h: 'Arts (painting, calligraphy, music)', KR3i: 'Catalogues and manuals (objects, plants)',
	KR3j: 'Miscellaneous schools', KR3k: 'Encyclopedias', KR3l: 'Fiction and anecdotes',
	KR4: 'Literature (collected works)', KR4a: 'Songs of Chu', KR4b: 'Individual collections: Han to Six Dynasties', KR4c: 'Individual collections: Tang',
	KR4d: 'Individual collections: Song', KR4e: 'Individual collections: Ming', KR4f: 'Individual collections: Qing', KR4g: 'Individual collections: modern',
	KR4h: 'Anthologies', KR4i: 'Criticism of poetry and prose', KR4j: 'Lyrics and drama (ci and qu)',
	KR5: 'Daoist canon', KR5a: 'Cavern of Perfection (Dongzhen)', KR5b: 'Cavern of Mystery (Dongxuan)', KR5c: 'Cavern of Spirit (Dongshen)',
	KR5d: 'Supplement: Great Mystery (Taixuan)', KR5e: 'Supplement: Great Peace (Taiping)', KR5f: 'Supplement: Great Purity (Taiqing)', KR5g: 'Supplement: Orthodox Unity (Zhengyi)',
	KR5h: 'Continuation of the Daoist canon', KR5i: 'Qing-dynasty Daoist writings', KR5j: 'Dunhuang Daoist manuscripts',
	KR6: 'Buddhist canon', KR6a: 'Āgama (early discourses)', KR6b: 'Jātaka and past-life stories', KR6c: 'Prajñāpāramitā (perfection of wisdom)', KR6d: 'Lotus Sūtra',
	KR6e: 'Avataṃsaka (Flower Garland)', KR6f: 'Ratnakūṭa (Jewel Heap)', KR6g: 'Nirvāṇa Sūtra', KR6h: 'Mahāsaṃnipāta (Great Assembly)', KR6i: 'Miscellaneous sūtras',
	KR6j: 'Esoteric (tantric) texts', KR6k: 'Vinaya (monastic discipline)', KR6l: 'Abhidharma', KR6m: 'Madhyamaka (Middle Way)', KR6n: 'Yogācāra',
	KR6o: 'Treatise collections', KR6p: 'Pure Land', KR6q: 'Chan (Zen)', KR6r: 'Histories and biographies', KR6s: 'Encyclopedic compilations',
	KR6t: 'Continued schools (Japan)', KR6u: 'Dunhuang manuscripts', KR6v: 'New compilations'
};

const dir = 'research/kanripo/';
const toc = JSON.parse(await readFile(dir + 'toc.json', 'utf8'));
for (const d of toc.divisions) {
	d.en = EN[d.id];
	for (const c of d.categories) c.en = EN[c.id];
}
await writeFile(dir + 'toc.json', JSON.stringify(toc));

const lines = ['# Kanripo: outline in English', '', `${toc.texts.length} texts. Category names translated; titles are still Chinese (each category shows its first five).`, ''];
for (const d of toc.divisions) {
	const dt = toc.texts.filter((/** @type {any} */ t) => t.division === d.id);
	lines.push(`## ${d.id} ${d.name} · ${d.en} (${dt.length})`, '');
	for (const c of d.categories) {
		const ct = dt.filter((/** @type {any} */ t) => t.category === c.id);
		lines.push(`- **${c.id} ${c.name} · ${c.en}** (${ct.length}): ${ct.slice(0, 5).map((/** @type {any} */ t) => t.title).join('、') || '—'}`);
	}
	lines.push('');
}
await writeFile(dir + 'toc-en.md', lines.join('\n'));
