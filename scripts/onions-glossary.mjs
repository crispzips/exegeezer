// Turns the plain text of Onions's *A Shakespeare Glossary* (second edition, revised, Oxford: Clarendon Press, 1925; HathiTrust
// osu.32435009912122, Google's OCR of the Ohio State copy) into markdown: a heading for each letter and a paragraph for each article,
// which opens with its headword in bold; the Addenda follow under a heading of their own. The prefatory pages are left out.
//   node scripts/onions-glossary.mjs path/to/osu.txt > shakespeare-glossary.md
import { readFileSync } from 'node:fs';

const BEGIN = '\nSHAKESPEARE GLOSSARY\nA\n';
const ADDENDA = '\nADDENDA\n';

const POS = '(?:sb|vb|adj|adv|prep|conj|pron|int|interj|v|pa|pl|aux)';
/** the head of an article: the word(s), then a colon, or a note in brackets, or "sb." or the like and then either; or the word alone (its senses are numbered on the next line) */
const HEADS = [
	// "abandoned: banished", "able vb.: to warrant", "absey-book, i.e. ABC-book: primer"
	new RegExp(`^(-?[A-Za-z][\\w'’.-]*(?:,? (?:i\\.e\\. )?[A-Za-z'’-]+){0,3}?(?: ${POS}\\.)?(?: \\[[^\\]]{1,12}\\])?):(?= |$)`),
	// "abate (1 the usual sense", "abode sb. (1 and 2", "abode vb. to bode"
	new RegExp(`^(-?[A-Za-z][\\w'’-]*(?: ${POS}\\.)?)(?= \\()`),
	new RegExp(`^(-?[a-z][\\w'’-]*(?: ${POS}\\.)) `)
];

/** heads that are taken even out of their place: a word or two of letters, then the colon or a bracket that opens with a sense number */
const RESCUE = [new RegExp(`^[a-z][a-z'’-]*(?: [a-z'’-]+)?(?: ${POS}\\.)?: `), new RegExp(`^[a-z][a-z'’-]*(?: ${POS}\\.)? \\((?:\\d|the )`)];

/** the first word of a headword, for the order @param {string} head */
const key = (head) => head.toLowerCase().replace(/^-/, '').replace(/[^a-z' ,-]/g, '').split(/[ ,]/)[0].replace(/[^a-z]/g, '');

/** the longest run of keys, kept in their order, that never goes back in the alphabet: their positions @param {string[]} keys */
function inOrder(keys) {
	/** @type {number[]} */ const tails = [];
	const prev = new Array(keys.length).fill(-1);
	keys.forEach((w, i) => {
		let lo = 0;
		let hi = tails.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (keys[tails[mid]] <= w) lo = mid + 1;
			else hi = mid;
		}
		tails[lo] = i;
		prev[i] = lo ? tails[lo - 1] : -1;
	});
	const kept = [];
	for (let i = tails.at(-1) ?? -1; i >= 0; i = prev[i]) kept.push(i);
	return kept.reverse();
}

/** @param {string} text @returns {{ letter: string, entries: { head: string, text: string }[] }[]} */
export function parse(text) {
	const from = text.indexOf(BEGIN);
	const split = text.indexOf(ADDENDA, from);
	const parts = [
		{ title: '', lines: text.slice(from + BEGIN.length - 2, split).split('\n') },
		{ title: 'Addenda', lines: text.slice(split + ADDENDA.length).split('\n') }
	];
	/** @type {{ letter: string, entries: { head: string, text: string }[] }[]} */
	const out = [];
	for (const { title, lines: raw } of parts) {
		// the page furniture: after "## p. 2 (#22) ###", a running title in capitals ("ABSTRACT -"), then the text
		/** @type {string[]} */
		const lines = [];
		for (let i = 0; i < raw.length; i++) {
			if (/^## p\./.test(raw[i])) {
				let j = i + 1;
				while (j < raw.length && !raw[j].trim()) j++;
				if (j < raw.length && !/[a-z]/.test(raw[j]) && !/^## p\./.test(raw[j])) i = j;
				continue;
			}
			// the end of the book: the scan's last pages
			if (raw[i].includes('UNIVERSITY LIBRARIES') || raw[i].includes('OHIO STATE')) break;
			lines.push(raw[i]);
		}
		// the lines that open an article, if they are as they should be: the articles of a letter are in order, so the longest run of
		// candidates in order is taken for the articles (the Addenda are in order too), and the rest are text
		/** @type {{ at: number, head: string, colon: boolean, line: string, k: string }[]} */
		const candidates = [];
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i].trim();
			if (!line || /^[A-Z]$/.test(line) || /^[A-Z]{2,}$/.test(line)) continue;
			let head = '';
			for (const re of HEADS) {
				const m = re.exec(line);
				if (m && m[1].length <= 60) {
					head = m[1];
					break;
				}
			}
			// a bare headword whose senses are numbered on the next line
			if (!head && /^-?[a-z][a-z'’-]*(?: (?:sb|vb|adj|adv|prep|conj|pron)\.)?$/.test(line) && /^1 /.test(lines[i + 1]?.trim() ?? '')) head = line;
			const k = key(head);
			if (head && k) candidates.push({ at: i, head, colon: line[head.length] === ':', line, k });
		}
		const kept = new Set(inOrder(candidates.map((c) => c.k)).map((n) => candidates[n].at));
		// the scan reads some columns out of order, so a plain head out of its place ("ability: wealth", "qualify (1 very common") is taken too
		for (const c of candidates) if (!kept.has(c.at) && RESCUE.some((re) => re.test(c.line))) kept.add(c.at);
		/** @type {{ head: string, text: string }[]} */
		const found = [];
		/** @type {{ head: string, lines: string[], colon: boolean } | null} */
		let entry = null;
		const close = () => {
			if (!entry) return;
			const joined = entry.lines.reduce((s, l) => (s ? (/[A-Za-z]-$/.test(s) ? (/^[A-Z]/.test(l) ? s + l : s.slice(0, -1) + l) : `${s} ${l}`) : l), '');
			const body = joined.replace(/\s+/g, ' ').trim();
			found.push({ head: entry.head, text: entry.colon ? `:${body ? ' ' : ''}${body}` : body });
			entry = null;
		};
		const byLine = new Map(candidates.map((c) => [c.at, c]));
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i].trim();
			if (!line || /^[A-Z]$/.test(line) || /^[A-Z]{2,}$/.test(line)) continue;
			const c = kept.has(i) ? byLine.get(i) : undefined;
			if (c) {
				close();
				entry = { head: new RegExp(`${POS}\\.$`).test(c.head) ? c.head : c.head.replace(/\.$/, ''), lines: [line.slice(c.head.length + (c.colon ? 1 : 0)).trim()].filter(Boolean), colon: c.colon };
			} else if (entry) entry.lines.push(line);
		}
		close();
		const entries = found.map((e, i) => ({ ...e, i, k: key(e.head) })).sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i));
		if (title) out.push({ letter: title, entries });
		else {
			for (const e of entries) {
				const letter = key(e.head)[0]?.toUpperCase() ?? '';
				if (out.at(-1)?.letter !== letter) out.push({ letter, entries: [] });
				out.at(-1)?.entries.push(e);
			}
		}
	}
	return out;
}

/** the markdown: a level-one heading for each letter (and the Addenda), and each article a paragraph opening with its headword in bold @param {ReturnType<typeof parse>} sections */
export function markdown(sections) {
	return sections.map(({ letter, entries }) => `# ${letter}\n\n${entries.map((e) => `**${e.head}**${e.text ? (/^:/.test(e.text) ? '' : ' ') + e.text : ''}`).join('\n\n')}`).join('\n\n') + '\n';
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
	const file = process.argv[2];
	if (!file) throw new Error('Give the path of the Ohio State text file');
	process.stdout.write(markdown(parse(readFileSync(file, 'utf8'))));
}
