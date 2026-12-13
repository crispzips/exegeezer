// Builds a catalogue of 御定佩文韻府 (KR3k0059): for every headword character, the chapter file
// and page it begins on, so a passage can be fetched from Kanripo on request instead of storing the book.
// Usage: node scripts/peiwen-catalogue.mjs <path to a clone of github.com/kanripo/KR3k0059> [out.json]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const dir = process.argv[2];
if (!dir) throw new Error('Give the path of a clone of kanripo/KR3k0059.');
const out = process.argv[3] ?? 'research/kanripo/peiwen-catalogue.json';
const ID = 'KR3k0059';
const files = readdirSync(dir).filter((f) => /^KR3k0059_\d{3}\.txt$/.test(f)).sort();

// the book spells some rhyme names two ways
const RHYME = { '五㣲韻': '五微韻', '十一眞韻': '十一真韻', '九靑韻': '九青韻', '十九晧韻': '十九皓韻' };
const clean = (s) => s.replace(/\u3000/g, '').replace(/¶$/, '');
const isHead = (/** @type {string} */ ch) => /\p{Script=Han}/u.test(ch);

/** @type {{ file: string, juan: string, tone: string, rhyme: string, part: string, contents: boolean, lines: string[] }[]} */
const parts = [];
for (const f of files) {
	const raw = readFileSync(`${dir}/${f}`, 'utf8');
	const juan = /^#\+PROPERTY: JUAN (.+)$/m.exec(raw)?.[1]?.trim() ?? '';
	if (!/^卷/.test(juan)) continue; // the front matter (序, 提要, 職名)
	const lines = raw.split('\n').filter((l) => !l.startsWith('#') );
	const rl = lines.find((l) => /(平聲|上聲|去聲|入聲)/.test(l.slice(0, 12)) && /韻/.test(l));
	if (!rl) continue;
	const m = /(上平聲|下平聲|上聲|去聲|入聲)\u3000*([一二三四五六七八九十]+[^\s\u3000¶]*?韻)([一二三四五六七八九十]*)/.exec(rl.replace(/¶/g, ''));
	parts.push({
		file: f,
		juan: juan.replace(/目録$|\s*目録$/, ''),
		tone: m?.[1] ?? '',
		rhyme: m?.[2] ?? '',
		part: m?.[3] ?? '',
		contents: /目録$/.test(juan.replace(/\s/g, '')),
		lines
	});
}

// the 目録 lists the headwords of the juan; its body file holds them in the same order
const headwords = [];
const contents = new Map(); // juan -> chars
for (const p of parts.filter((x) => x.contents)) {
	const i = p.lines.findIndex((l) => /韻/.test(l) && /聲/.test(l));
	const chars = [];
	for (const l of p.lines.slice(i + 1)) {
		if (l.startsWith('<pb')) continue;
		for (const w of clean(l).split('\u3000')) for (const c of [...w]) if (isHead(c)) chars.push(c);
	}
	contents.set(p.juan.replace(/\s/g, ''), chars);
}

let missing = 0;
for (const p of parts.filter((x) => !x.contents)) {
	const key = p.juan.replace(/\s/g, '');
	const wanted = contents.get(key) ?? [];
	let page = '';
	const found = [];
	const body = p.lines;
	const start = body.findIndex((l) => /韻/.test(l) && /聲/.test(l)) + 1;
	const marks = []; // line index, page
	for (const l of body.slice(0, start)) page = /^<pb:[^_]+_[A-Z]+_(\d{3}-\d+[ab])>/.exec(l)?.[1] ?? page;
	for (let i = start; i < body.length; i++) {
		const pb = /^<pb:[^_]+_[A-Z]+_(\d{3}-\d+[ab])>/.exec(body[i]);
		if (pb) { page = pb[1]; continue; }
		marks.push({ i, page, text: body[i].replace(/¶$/, '') });
	}
	// a headword opens its block at the start of a line: "字(反切 …" (the sound given as 某某切 or 音)
	const wantedSet = new Set(wanted);
	for (const m of marks) {
		const c = [...m.text][0];
		if (!c || !isHead(c)) continue;
		const rest = m.text.slice(c.length);
		if (rest[0] !== '(') continue;
		if (!/^\([^)]{0,14}?(切|音|同|讀|叶)/.test(rest)) continue;
		found.push({ char: c, page: m.page, line: m.i, chars: 0 });
	}
	found.forEach((f, n) => {
		const next = found.slice(n + 1).find((g) => g.line >= 0);
		const to = next ? next.line : body.length;
		f.chars = f.line < 0 ? 0 : body.slice(f.line, to).filter((l) => !l.startsWith('<pb')).join('').replace(/¶/g, '').length;
	});
	// whatever the contents list names but the text never opens is kept, unplaced
	const placed = new Set(found.map((f) => f.char));
	for (const c of wanted) if (!placed.has(c)) found.push({ char: c, page: '', line: -1, chars: 0 });
	missing += found.filter((f) => f.line < 0).length;
	void wantedSet;
	for (const f of found)
		headwords.push({ char: f.char, juan: key, file: p.file, page: f.page, tone: p.tone, rhyme: p.tone === '去聲' && p.rhyme === '八齊韻' ? '八霽韻' : (RHYME[p.rhyme] ?? p.rhyme), chars: f.chars, found: f.line >= 0 });
}

const result = { id: ID, title: '御定佩文韻府', headwords: headwords.length, unplaced: missing, entries: headwords };
writeFileSync(out, JSON.stringify(result));
// what the app ships: only the headwords with a block of their own, as [headword, file number, page, characters, tone, rhyme, volume]
const shipped = headwords.filter((h) => h.found).map((h) => [h.char, +/_(\d{3})\.txt$/.exec(h.file)[1], h.page, h.chars, h.tone, h.rhyme, h.juan]);
writeFileSync(new URL('../src/lib/server/sources/peiwen-headwords.json', import.meta.url), JSON.stringify(shipped));
const byRhyme = new Map();
void 0;
for (const h of headwords) byRhyme.set(`${h.tone}|${h.rhyme}`, (byRhyme.get(`${h.tone}|${h.rhyme}`) ?? 0) + 1);
console.log(`${headwords.length} headwords, ${byRhyme.size} rhymes, ${missing} not placed`);
