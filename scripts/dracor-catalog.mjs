// Writes src/lib/server/sources/dracor-catalog.json: the plays of DraCor (the Drama Corpora Project, dracor.org), each with the
// title, authors, language and dates DraCor's API gives it, and the corpus it is in. One request for the list of corpora and one
// for each corpus, a second apart; no play's text is fetched here (the adapter does that, only when someone imports one).
//
//   node scripts/dracor-catalog.mjs
import { writeFileSync } from 'node:fs';

const API = 'https://dracor.org/api/v1';
const OUT = new URL('../src/lib/server/sources/dracor-catalog.json', import.meta.url);
const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** @param {string} url */
async function get(url) {
	const res = await fetch(url, {
		headers: { 'user-agent': 'Exegeezer catalogue builder', accept: 'application/json' },
		signal: AbortSignal.timeout(120000)
	});
	if (!res.ok) throw new Error(`${url}: ${res.status}`);
	return res.json();
}

/** @param {unknown} y */
const year = (y) => {
	const n = Number(String(y ?? '').match(/-?\d{3,4}/)?.[0]);
	return Number.isFinite(n) && n !== 0 ? n : null;
};

const corpora = await get(`${API}/corpora`);
/** @type {object[]} */
const out = [];
for (const c of corpora) {
	await sleep(1000);
	const d = await get(`${API}/corpora/${c.name}`);
	console.log(`${c.name}: ${d.plays?.length ?? 0} plays (${d.licence ?? 'no licence given'})`);
	out.push({
		corpus: { name: c.name, title: d.title, licence: d.licence ?? '', licenceUrl: d.licenceUrl ?? '', repository: d.repository ?? '', commit: d.commit ?? '' },
		plays: (d.plays ?? []).map((/** @type {any} */ p) => [
			p.name,
			p.title,
			p.titleEn && p.titleEn !== p.title ? p.titleEn : '',
			(p.authors ?? []).map((/** @type {any} */ a) => a.fullname || a.name).filter(Boolean).join('; '),
			p.language ?? '',
			year(p.yearNormalized) ?? year(p.yearWritten) ?? year(p.yearPremiered) ?? year(p.yearPrinted),
			p.id ?? ''
		])
	});
}
writeFileSync(OUT, JSON.stringify(out));
console.log(`wrote ${out.reduce((n, c) => n + c.plays.length, 0)} plays in ${out.length} corpora`);
