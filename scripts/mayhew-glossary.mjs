// Turns the plain text of Mayhew's *A Select Glossary of Bible Words* (1890; HathiTrust wu.89094586476, Google's OCR) into markdown:
// a heading for each letter and a paragraph for each entry, which opens with its headword in bold. Only the Bible Glossary part is
// read (the Prayer Book Glossary that follows it is left out), after its short introduction.
//   node scripts/mayhew-glossary.mjs path/to/wu.txt > mayhew-bible-glossary.md
import { readFileSync } from 'node:fs';

const BEGIN = '\nA\nABADDON';
const END = 'GLOSSARY OF IMPORTANT WORDS & PHRASES';

/** a headword: capitals (and spaces, apostrophes, hyphens, commas) of three or more letters, then what opens the article's text */
const HEAD = /^((?:[A-Z][A-Z'’-]*)(?:[ ,]+[A-Z][A-Z'’-]*)*)(?= *[(.,;:\d]|$| [A-Za-z])/;

/** printed in capitals but not articles: running titles and the books' abbreviations */
const NOT = new Set(['BIBLE GLOSSARY', 'LXX', 'VAR', 'AIDS']);

/** @param {string} text @returns {{ letter: string, entries: { head: string, text: string }[] }[]} */
export function parse(text) {
	const from = text.indexOf(BEGIN);
	let to = text.indexOf(END, from);
	if (to < 0) to = text.length;
	const lines = text.slice(from, to).replace(/\r/g, '').split('\n');

	// the page furniture: after "## p. 15 (#10) ###", the guide words (three capitals) and "BIBLE GLOSSARY.", then the text
	/** @type {string[]} */
	const body = [];
	for (let i = 0; i < lines.length; i++) {
		if (/^## p\./.test(lines[i])) {
			let j = i + 1;
			while (j < lines.length && j < i + 6 && !/^BIBLE GLOSSARY\.?$/.test(lines[j]) && !/^## p\./.test(lines[j])) j++;
			if (/^BIBLE GLOSSARY\.?$/.test(lines[j] ?? '')) i = j;
			else i = j - 1;
			continue;
		}
		body.push(lines[i]);
	}

	// (the scan has some pages more than once and not all in their order, so an article is kept where it is first met, and the articles of
	// a letter are put in order afterwards)
	/** @type {Map<string, { head: string, text: string }>} */
	const found = new Map();
	/** @type {{ head: string, lines: string[] } | null} */
	let entry = null;
	const close = () => {
		if (!entry) return;
		const text = entry.lines.join(' ').replace(/(\p{L})- (\p{L})/gu, '$1$2').replace(/\s+/g, ' ').trim();
		const key = entry.head.toLowerCase();
		if (!found.has(key)) found.set(key, { head: entry.head, text });
		entry = null;
	};
	for (const raw of body) {
		const line = raw.trim();
		if (!line) continue;
		// a lone letter is a heading (or a printer's signature, "B" at the foot of a page): either way it is not text; the letters' headings
		// are taken from the entries (the book prints none for O)
		if (/^[A-Z]\d?$/.test(line)) continue;
		const m = HEAD.exec(line);
		const head = m?.[1].replace(/[ ,]+$/, '');
		if (head && head.replace(/[^A-Z]/g, '').length >= 3 && !(/^[A-Z]{3}$/.test(line)) && !NOT.has(head)) {
			close();
			entry = { head, lines: [line.slice(head.length)] };
		} else if (entry) entry.lines.push(line);
	}
	close();
	/** @type {{ letter: string, entries: { head: string, text: string }[] }[]} */
	const out = [];
	for (const e of [...found.values()].sort((a, b) => (a.head.toLowerCase() < b.head.toLowerCase() ? -1 : 1))) {
		if (out.at(-1)?.letter !== e.head[0]) out.push({ letter: e.head[0], entries: [] });
		out.at(-1)?.entries.push(e);
	}
	return out;
}

/** the markdown: a level-one heading for each letter, and each entry a paragraph opening with its headword in bold @param {ReturnType<typeof parse>} sections */
export function markdown(sections) {
	return sections.map(({ letter, entries }) => `# ${letter}\n\n${entries.map((e) => `**${e.head}**${/^[.,;:]/.test(e.text) ? '' : ' '}${e.text}`).join('\n\n')}`).join('\n\n') + '\n';
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
	const file = process.argv[2];
	if (!file) throw new Error('Give the path of the Wisconsin text file');
	process.stdout.write(markdown(parse(readFileSync(file, 'utf8'))));
}
