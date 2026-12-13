// Builds catalogues of eight of the great Kanripo compendia (類書), seven here and the 御定佩文韻府 in peiwen-catalogue.mjs: for each
// topic heading in the text, the chapter file, line and page where its passage begins and how long it runs, so a passage can be fetched
// from GitHub on request instead of storing the book.
// Usage: node scripts/compendia-catalogue.mjs <folder holding clones of github.com/kanripo/KR3k00NN> [out.json]
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const dir = process.argv[2];
if (!dir) throw new Error('Give the folder that holds the clones.');
const out =
	process.argv[3] ?? new URL('../src/lib/server/sources/compendia-headings.json', import.meta.url);

const SP = '\u3000';
const NUM = '[一二三四五六七八九十百]';
// a heading: a short run with no punctuation, optionally with a bracketed note ((三十一則/), (文字/))
const HEADING =
	/^[^\s\u3000()（）。，、：；「」『』]{1,16}(?:\([^)]{0,12}\))?(?:\u3000+\([^)]{0,12}\))*$/;
const NOT = /(卷|欽定四庫全書|目録|目錄|提要|撰$)/;

/**
 * Every book: `part` says what a 部/門/類 line looks like (it names the section a topic belongs to, and is not itself a passage);
 * `mid` says what a topic line looks like in the middle of a volume, as (indent, text) → boolean; the first lines of a volume after its
 * title (its header) are read separately.
 */
const BOOKS = {
	KR3k0012: {
		title: '太平御覽',
		part: /部$/,
		volumeOnly: true // its topics inside a volume are not marked apart from the quotations: one passage per volume
	},
	KR3k0013: { title: '册府元龜', part: /部$/, mid: (i) => i === 3 },
	KR3k0032: { title: '玉海', part: null, mid: () => false, alone: true },
	KR3k0046: { title: '經濟類編', part: /類[一二三四五六七八九十百]*$/, mid: (i) => i === 2 },
	KR3k0055: {
		title: '御定淵鑑類函',
		part: /部[一二三四五六七八九十百]*(\(.*)?$/,
		mid: (i) => i === 2 || i === 3
	},
	KR3k0056: {
		title: '御定駢字類編',
		part: /門[一二三四五六七八九十百]*$/,
		mid: (i) => i === 2 || i === 3
	},
	KR3k0057: {
		title: '御定分類字錦',
		part: null,
		mid: (i, t) => (i === 2 || i === 3) && new RegExp(`^[^\\s（）()]{1,6}第${NUM}+$`).test(t)
	},
	KR3k0058: {
		title: '御定子史精華',
		part: /部[一二三四五六七八九十百]*$/,
		mid: (i) => i === 2 || i === 3
	}
};

/** @param {string} raw */
const parseLine = (raw) => {
	const line = raw.replace(/¶$/, '');
	const indent = line.length - line.replace(new RegExp(`^${SP}+`), '').length;
	return { indent, text: line.slice(indent).trim() };
};

const result = {};
for (const [id, book] of Object.entries(BOOKS)) {
	const root = existsSync(`${dir}/${id}`) ? `${dir}/${id}` : dir;
	const files = readdirSync(root)
		.filter((f) => new RegExp(`^${id}_\\d{3}\\.txt$`).test(f))
		.sort();
	/** @type {string[]} */
	const parts = [];
	const partIndex = (/** @type {string} */ p) => {
		let i = parts.indexOf(p);
		if (i < 0) i = parts.push(p) - 1;
		return i;
	};
	/** @type {(string | number)[][]} */
	const rows = [];
	/** @type {Set<string>} 玉海's 門 names, learnt from the volume headers */
	const known = new Set();
	/** @type {{ n: number, lines: string[] }[]} */
	const volumes = [];
	for (const f of files) {
		const lines = readFileSync(`${root}/${f}`, 'utf8').split('\n');
		if (/目[録錄]/.test(lines.find((l) => l.startsWith('#+PROPERTY: JUAN')) ?? '')) continue;
		const n = +/_(\d{3})\.txt$/.exec(f)?.[1];
		if (n) volumes.push({ n, lines });
	}
	let part = ''; // the 部 in force, carried from volume to volume
	for (const { n, lines } of volumes) {
		// the header: the lines after the volume's title line that are indented and short (a 部 and its topics)
		let t = lines.findIndex(
			(l) =>
				/卷/.test(l) &&
				!l.startsWith('#') &&
				!l.startsWith('<pb') &&
				/(御|太平|册府|冊府|玉海|經濟|欽定)/.test(l)
		);
		if (t < 0) t = 0;
		/** @type {{ line: number, indent: number, text: string, page: string }[]} */
		const header = [];
		let page = '';
		for (let i = 0; i < t; i++)
			page = /^<pb:[^_]+_[A-Za-z]+_(\d{3}-\d+[ab])>/.exec(lines[i])?.[1] ?? page;
		for (let i = t + 1; i < Math.min(lines.length, t + 14); i++) {
			const raw = lines[i];
			if (raw.startsWith('#')) continue;
			const pb = /^<pb:[^_]+_[A-Za-z]+_(\d{3}-\d+[ab])>/.exec(raw);
			if (pb) {
				page = pb[1];
				continue;
			}
			const { indent, text } = parseLine(raw);
			if (!text) continue;
			if (/(宋|明|清|唐)\s*\S*\s*撰/.test(text) || /^[宋明清唐元]\S{1,8}撰$/.test(text)) continue;
			const isHead = indent >= 1 && HEADING.test(text) && !NOT.test(text);
			const alone =
				book.alone &&
				indent === 0 &&
				header.length > 0 &&
				HEADING.test(text) &&
				header.at(-1).line === i - 1;
			if (!isHead && !alone) break;
			header.push({ line: i, indent, text, page });
		}
		/** @type {{ line: number, page: string, text: string, part: string }[]} */
		const heads = [];
		const take = (/** @type {typeof header[number]} */ h) => {
			const partLike = book.part ? book.part.test(h.text) : false;
			if (partLike) part = h.text.replace(/\(.*$/, '').replace(new RegExp(`${NUM}+$`), '');
			return partLike;
		};
		if (id === 'KR3k0032' && header[0]) {
			part = header[0].text;
			known.add(part);
			header
				.slice(1)
				.forEach((h) => heads.push({ line: h.line, page: h.page, text: h.text, part }));
		} else if (id === 'KR3k0057' && header[0]) {
			part = header[0].text;
			header
				.slice(1)
				.forEach((h) => heads.push({ line: h.line, page: h.page, text: h.text, part }));
		} else if (book.volumeOnly) {
			// the 部 is the first header line that names one; a volume that begins with its topic goes on under the last 部
			const named = header.find((h) => /部/.test(h.text));
			if (named) part = named.text.replace(new RegExp(`${NUM}+$`), '');
			const topics = header.filter((h) => h !== named).map((h) => h.text);
			heads.push({
				line: header[0]?.line ?? t,
				page: header[0]?.page ?? '',
				text: topics.join(' · ') || part,
				part
			});
		} else {
			for (const h of header)
				if (!take(h)) heads.push({ line: h.line, page: h.page, text: h.text, part });
			if (!heads.length && header.length)
				heads.push({ line: header[0].line, page: header[0].page, text: header[0].text, part });
		}
		// topics further down the volume
		if (!book.volumeOnly) {
			const first = Math.max(t + 1, header.at(-1)?.line ?? t) + 1;
			for (let i = first; i < lines.length; i++) {
				const raw = lines[i];
				if (raw.startsWith('#')) continue;
				const pb = /^<pb:[^_]+_[A-Za-z]+_(\d{3}-\d+[ab])>/.exec(raw);
				if (pb) {
					page = pb[1];
					continue;
				}
				const { indent, text } = parseLine(raw);
				if (!text || !HEADING.test(text) || NOT.test(text)) continue;
				if (id === 'KR3k0032') {
					const gate = indent === 1 && known.has(text);
					const topic =
						indent === 0 &&
						text.length <= 10 &&
						!(lines[i - 1] ?? '').replace(/¶$/, '').trim() &&
						!(lines[i + 1] ?? '').replace(/¶$/, '').trim();
					if (gate) part = text;
					if (gate || !topic) continue;
				} else if (book.part?.test(text) && (indent === 2 || indent === 1)) {
					part = text.replace(/\(.*$/, '').replace(new RegExp(`${NUM}+$`), '');
					continue;
				} else if (!book.mid?.(indent, text)) continue;
				heads.push({ line: i, page, text, part });
			}
		}
		heads.sort((a, b) => a.line - b.line);
		heads.forEach((h, k) => {
			const end = heads[k + 1]?.line ?? lines.length;
			const chars = lines
				.slice(h.line, end)
				.filter((l) => !l.startsWith('<pb') && !l.startsWith('#'))
				.join('')
				.replace(/[¶\s\u3000]/g, '').length;
			rows.push([n, h.line, h.page, chars, partIndex(h.part), h.text]);
		});
	}
	result[id] = { title: book.title, parts, rows };
	const sizes = rows.map((r) => /** @type {number} */ (r[3])).sort((a, b) => a - b);
	console.log(
		`${id} ${book.title}: ${rows.length} passages in ${volumes.length} volumes, ${parts.length} parts; median ${sizes[sizes.length >> 1]} chars, p90 ${sizes[Math.floor(sizes.length * 0.9)]}, max ${sizes.at(-1)}`
	);
}
writeFileSync(out, JSON.stringify(result));
