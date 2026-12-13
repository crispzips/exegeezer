// Writes src/lib/server/sources/kanripo-emperors.json: for the emperors Kanripo names as authors by temple or posthumous name alone
// (元帝, 聖祖, 玄宗 …: shared by many emperors), the one emperor meant, with the years Wikidata (CC0) gives for his life and reign.
// A name is told apart by the dynasty the catalogue gives the person (or, failing that, the text). The pairs below were chosen by
// hand from the catalogue's authors (every name ending in 帝, 祖 or 宗 whose Wikidata candidates were checked); a name left out
// keeps whatever dates Kanripo itself gives. Add a line, run this, and the adapter uses it.
//
//   node scripts/kanripo-emperors.mjs
import { writeFileSync } from 'node:fs';

/** "name|dynasty" as the catalogue writes them → Wikidata item */
const EMPERORS = {
	'元帝|梁': 'Q1149114', // Emperor Yuan of Liang
	'玄宗|唐': 'Q9746', // Emperor Xuanzong of Tang
	'玄宗明皇帝|唐': 'Q9746',
	'玄宗李隆基|唐': 'Q9746',
	'太宗|唐': 'Q9701', // Emperor Taizong of Tang
	'太宗趙炅|宋': 'Q7473', // Emperor Taizong of Song
	'太宗|北宋': 'Q7473',
	'真宗|北宋': 'Q7475',
	'真宗皇帝|宋': 'Q7475',
	'仁宗|北宋': 'Q7477',
	'徽宗|宋': 'Q7486', // Emperor Huizong of Song
	'高宗趙構|唐': 'Q7489', // Emperor Gaozong of Song (the catalogue gives his dynasty as 唐)
	'孝宗帝|宋': 'Q7492',
	'太祖|明': 'Q9957', // Hongwu
	'太宗朱棣|明': 'Q9965', // Yongle: Kanripo uses his first temple name 太宗; his later one is 成祖
	'太宗|明': 'Q9965',
	'成祖|明': 'Q9965',
	'永樂帝|': 'Q9965',
	'世祖|清': 'Q310453', // Shunzhi
	'聖祖|清': 'Q17790', // Kangxi
	'聖祖玄燁|清': 'Q17790',
	'世宗|清': 'Q317839', // Yongzheng
	'世宗皇帝|清': 'Q317839',
	'世宗胤禛|清': 'Q317839',
	'世宗胤禎|清': 'Q317839', // (a variant spelling of his name, in the catalogue)
	'高宗|清': 'Q19133', // Qianlong
	'高宗弘曆|清': 'Q19133',
	'德宗|清': 'Q299710' // Guangxu
};

const ids = [...new Set(Object.values(EMPERORS))];
const query = `SELECT ?p ?en (YEAR(?b) AS ?by) ?bp (YEAR(?d) AS ?dy) ?dp (YEAR(?s) AS ?r1) (YEAR(?e) AS ?r2) WHERE {
  VALUES ?p { ${ids.map((i) => `wd:${i}`).join(' ')} }
  ?p p:P39 ?st . ?st ps:P39 wd:Q268218 .
  OPTIONAL { ?st pq:P580 ?s } OPTIONAL { ?st pq:P582 ?e }
  OPTIONAL { ?p p:P569/psv:P569 ?bv . ?bv wikibase:timeValue ?b ; wikibase:timePrecision ?bp }
  OPTIONAL { ?p p:P570/psv:P570 ?dv . ?dv wikibase:timeValue ?d ; wikibase:timePrecision ?dp }
  OPTIONAL { ?p rdfs:label ?en FILTER(LANG(?en) = "en") }
}`;
const res = await fetch('https://query.wikidata.org/sparql?' + new URLSearchParams({ query }), { headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'Exegeezer/0.1 (emperor table script)' } });
if (!res.ok) throw new Error(`Wikidata answered ${res.status}`);
const rows = (await res.json()).results.bindings;

/** @param {number} n a year as personae keep it (four digits, a minus before the common era) */
const year = (n) => `${n < 0 ? '-' : ''}${String(Math.abs(n)).padStart(4, '0')}`;
/** @type {Record<string, { en: string, lived: [string, string], reigned: [string, string] }>} */
const byId = {};
for (const id of ids) {
	const mine = rows.filter((r) => r.p.value.endsWith(`/${id}`));
	if (!mine.length) throw new Error(`${id} has no emperor statement in Wikidata`);
	const get = (/** @type {string} */ k) => mine.map((r) => (r[k] ? Number(r[k].value) : null)).filter((n) => n !== null);
	/** Wikidata may hold several dates (one of a year only, from a source, one exact): the most precise wins @param {string} year @param {string} precision */
	const exact = (year, precision) => {
		const best = mine.filter((r) => r[year] && r[precision]).sort((a, b) => Number(b[precision].value) - Number(a[precision].value))[0];
		return best ? Number(best[year].value) : undefined;
	};
	const born = exact('by', 'bp');
	const died = exact('dy', 'dp');
	const starts = get('r1');
	const ends = get('r2');
	if (born === undefined || died === undefined || !starts.length || !ends.length) throw new Error(`${id} (${mine[0].en?.value}) lacks a birth, death or reign year in Wikidata`);
	byId[id] = { en: mine[0].en?.value ?? '', lived: [year(born), year(died)], reigned: [year(Math.min(...starts)), year(Math.max(...ends))] };
}
/** @type {Record<string, unknown>} */
const table = {};
for (const [key, id] of Object.entries(EMPERORS)) table[key] = { qid: id, ...byId[id] };
writeFileSync(new URL('../src/lib/server/sources/kanripo-emperors.json', import.meta.url), JSON.stringify(table, null, '\t'));
for (const id of ids) console.log(id, byId[id].en, 'lived', byId[id].lived.join('..'), 'reigned', byId[id].reigned.join('..'));
