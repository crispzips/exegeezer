/** A Markdown table's divider row: "| :---- | ---: |" or "--- | :-:" */
const DIVIDER = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/;

/** A Markdown list item: "- item", "* item", "+ item", "1. item", "1) item" (not a rule like "* * *") */
const LIST_ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])\s+\S/;
const RULE = /^\s*(?:[-*_]\s*){3,}$/;
/** A line ending in a lone backslash: Markdown's line break (a line of verse, say), so the next line is of the same paragraph */
const LINE_BREAK = /(?<!\\)\\$/;

/**
 * Split text into paragraph objects (one per line break), except that a fenced code block
 * (from a line starting with ``` or ~~~ to the matching closing fence) stays together as one
 * paragraph, its lines (and the blank ones between them) and their indentation kept; and a
 * Markdown table (a header row, its divider row, and the rows with a "|" that follow it with
 * no blank line between) stays together as one paragraph too. So do lines ending in a backslash and the line after them: the
 * paragraph keeps the line breaks, without the backslashes.
 *
 * `level` is the header level of the paragraph: 1-6 for a Markdown header
 * ("# Title" = 1, "### Part" = 3), or 0 for ordinary text. Documents that have
 * any non-zero level are treated as hierarchical. (A line inside a code block is never a header.)
 *
 * @param {string} text
 * @param {boolean} [markdown] read the text as Markdown lists
 * @returns {{ id: string, originalIndex: number, text: string, level: number, children: unknown[] }[]}
 */
export function splitParagraphs(text, markdown = false) {
	/** @type {string[]} */
	const chunks = [];
	/** @type {string[] | null} the lines of the code block being read */
	let code = null;
	/** the fence that opened it (a closing fence is the same character, at least as long) */
	let fence = '';
	/** whether the last paragraph is a table that the next row can join */
	let table = false;
	/** the line just read, if it is the last paragraph (a blank line between a row and a divider makes no table) */
	let prevLine = '';
	/** whether the last paragraph is ordinary text or a list that a list item can join (not a header, code block or table) */
	let joinable = false;
	/** the lines so far of a paragraph broken into several @type {string[]} */
	let broken = [];
	for (const raw of text.split(/\r\n|\n|\r/)) {
		if (code) {
			code.push(raw.trimEnd());
			const close = /^\s*(`{3,}|~{3,})\s*$/.exec(raw);
			if (close && close[1][0] === fence[0] && close[1].length >= fence.length) {
				chunks.push(code.join('\n'));
				joinable = false;
				code = null;
			}
			continue;
		}
		const open = /^\s*(`{3,}|~{3,})/.exec(raw);
		if (open && !(open[1][0] === '`' && raw.slice(open[0].length).includes('`'))) {
			code = [raw.trim()];
			fence = open[1];
			continue;
		}
		let line = raw.trim();
		if (LINE_BREAK.test(line) && !table && !LIST_ITEM.test(line) && !headerLevel(line)) {
			broken.push(line.slice(0, -1).trimEnd());
			continue;
		}
		if (broken.length) {
			line = [...broken, line].filter(Boolean).join('\n');
			broken = [];
		}
		// a table row joins the table above it (the table began with a header row and its divider row)
		if (table && line.includes('|')) {
			chunks[chunks.length - 1] += `\n${line}`;
			continue;
		}
		table = false;
		// in Markdown, a list item joins the paragraph (or list) above it, indentation kept
		if (markdown && joinable && LIST_ITEM.test(raw) && !RULE.test(raw)) {
			chunks[chunks.length - 1] += `\n${raw.trimEnd().replace(/^[ \t]+/, (m) => m.replace(/\t/g, '    '))}`;
			prevLine = line;
			continue;
		}
		// a divider row ("| :--- | ---: |") under a row with a "|" in it makes that row the header of a table
		const above = chunks[chunks.length - 1];
		if (line.includes('|') && DIVIDER.test(line) && prevLine === above && above?.includes('|') && !above.includes('\n')) {
			chunks[chunks.length - 1] += `\n${line}`;
			joinable = false;
			table = true;
			continue;
		}
		if (line) {
			chunks.push(line); // drop empty chunks
			joinable = !headerLevel(line);
		}
		prevLine = line;
	}
	if (broken.length) chunks.push(broken.join('\n'));
	if (code) chunks.push(code.join('\n')); // a fence left open runs to the end, as in Markdown
	return chunks.map((p, i) => ({
		id: crypto.randomUUID(), // stable key that survives reordering
		originalIndex: i,
		text: p,
		level: p.startsWith('```') || p.startsWith('~~~') ? 0 : headerLevel(p),
		children: []
	}));
}

/**
 * Markdown ATX header level of a line ("## Title" -> 2), or 0 if it isn't one.
 * @param {string} line
 */
function headerLevel(line) {
	const match = /^(#{1,6})\s+\S/.exec(line);
	return match ? match[1].length : 0;
}
