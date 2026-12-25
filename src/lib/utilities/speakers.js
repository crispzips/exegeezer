/**
 * Finds who speaks in a text being imported, from the way its paragraphs are labelled. Four ways of labelling a speech are
 * read: a leading bold name ("**HAMLET** To be…"), a name and colon ("Socrates: Tell me…"), a capitalised name and full
 * stop ("HAMLET. To be…"), and a short name in a paragraph of its own before the speech ("Soc."). A text is read by the one
 * way it uses most. Nothing is guessed from the sense of the words: a novel's quoted speech is not found.
 *
 * No words are lost: every label is kept (or moved) to the start of its speech in bold, as imported plays have it, where
 * the character views leave it out.
 */

/** @typedef {{ text: string, level: number }} P */

const FORMS = {
	bold: /^\*\*([^*\n]{1,60}?)\*\*[.:]?(?:\s+|$)([\s\S]*)$/,
	colon: /^([A-Z][^:\n.!?"“]{0,40}):\s+(\S[\s\S]*)$/,
	capitals: /^(\p{Lu}[\p{Lu}'’ -]{1,30})\.\s+(\S[\s\S]*)$/u,
	alone: /^(\p{Lu}\p{Ll}{1,11}\.)$/u
};

/** words that begin labels of other kinds, or make a whole paragraph of their own */
const NOT_NAMES = new Set(
	'note notes chapter section part book act scene figure table example warning tip summary source see ibid answer yes no true false certainly indeed quite why how what so well good very exactly nay aye'.split(' ')
);

/** @param {string} label */
const bare = (label) => label.trim().replace(/[.:,]+$/, '').trim();

/** @param {string} label */
function isName(label) {
	const words = bare(label).split(/\s+/);
	if (!words[0] || words.length > 5 || /\d/.test(label)) return false;
	if (NOT_NAMES.has(words[0].toLowerCase())) return false;
	return words.every((w) => /^(\p{Lu}|of$|the$|and$|de$|von$|van$)/u.test(w));
}

/** @param {P} p @param {keyof typeof FORMS} form */
function read(p, form) {
	if (p.level > 0) return null;
	const m = FORMS[form].exec(p.text);
	if (!m || !isName(m[1])) return null;
	return { label: m[1].trim(), rest: m[2] ?? '' };
}

/** @param {string} label */
const keyOf = (label) => bare(label).toLowerCase();

/**
 * The way the text labels its speeches, and the labels that count; null when it has no two speakers who each speak twice.
 * @param {P[]} paragraphs
 */
function formOf(paragraphs) {
	let best = null;
	for (const form of /** @type {(keyof typeof FORMS)[]} */ (Object.keys(FORMS))) {
		/** @type {Map<string, number>} */
		const uses = new Map();
		for (let i = 0; i < paragraphs.length; i++) {
			const found = read(paragraphs[i], form);
			if (!found) continue;
			uses.set(keyOf(found.label), (uses.get(keyOf(found.label)) ?? 0) + 1);
			// the paragraph after a name on its own is what is said, however short ("Yes.")
			if (form === 'alone') i++;
		}
		const repeated = [...uses].filter(([, n]) => n > 1);
		if (repeated.length < 2) continue;
		const total = repeated.reduce((sum, [, n]) => sum + n, 0);
		// a minor part may speak only once, where the way of labelling leaves little doubt
		const keys = new Set((form === 'bold' || form === 'capitals' ? [...uses] : repeated).map(([k]) => k));
		if (!best || total > best.total) best = { form, total, keys };
	}
	return best;
}

const COMMON = new Set('and any anything another answer anyone anybody anyhow anyway are all but for not now nor the then there this that they what when where which who why will with you your yes men'.split(' '));

/**
 * A character's name from its label: capitals are set in title case, and an abbreviation ("Soc.") is filled out with the
 * word of the text that begins with it and occurs most, if one occurs often.
 * @param {string} label @param {Map<string, number>} words how often each capitalised word occurs
 */
function nameOf(label, words) {
	const stem = bare(label);
	if (label.trim().endsWith('.') && stem.length >= 2 && /^\p{Lu}\p{Ll}+$/u.test(stem)) {
		const full = [...words]
			.filter(([w, n]) => n >= 3 && w.length > stem.length && w.startsWith(stem) && w !== `${stem}s` && !COMMON.has(w.toLowerCase()))
			.sort((a, b) => b[1] - a[1])[0];
		if (full) return full[0];
	}
	if (stem !== stem.toUpperCase() || stem.length < 3) return stem;
	return stem.toLowerCase().replace(/(^|[\s-])(\p{Ll})/gu, (_, before, letter) => before + letter.toUpperCase()).replace(/ (Of|The|And) /g, (s) => s.toLowerCase());
}

/**
 * @template {P} T
 * @param {T[]} paragraphs
 * @returns {{ paragraphs: (T & { speaker?: string })[], speakers: { key: string, name: string }[] }} `speaker` is a
 * speaker's key; with no speakers found the paragraphs are those given
 */
export function findSpeakers(paragraphs) {
	const found = formOf(paragraphs);
	if (!found) return { paragraphs, speakers: [] };
	const { form, keys } = found;
	/** @type {Map<string, string>} key -> the label as first met */
	const labels = new Map();
	/** @type {(T & { speaker?: string })[]} */
	const out = [];
	/** whose speech runs on, after a name on its own, to the next name or heading */
	let current = '';
	for (let i = 0; i < paragraphs.length; i++) {
		const p = paragraphs[i];
		if (p.level > 0) {
			current = '';
			out.push(p);
			continue;
		}
		const read_ = read(p, form);
		const key = read_ && keys.has(keyOf(read_.label)) ? keyOf(read_.label) : '';
		if (!read_ || !key) {
			out.push(current ? { ...p, speaker: current } : p);
			continue;
		}
		if (form === 'alone') {
			const next = paragraphs[i + 1];
			if (!next || next.level > 0) {
				out.push(p);
				continue;
			}
			current = key;
			out.push({ ...next, text: `**${read_.label}** ${next.text}`, speaker: key });
			i++;
		} else {
			// (a bold name is already as imported plays have it)
			out.push({ ...p, text: form === 'bold' ? p.text : `**${read_.label}${form === 'colon' ? ':' : '.'}** ${read_.rest}`, speaker: key });
		}
		if (!labels.has(key)) labels.set(key, read_.label);
	}
	/** @type {Map<string, number>} */
	const words = new Map();
	for (const p of paragraphs) for (const [w] of p.text.replace(FORMS.alone, '').matchAll(/\p{Lu}\p{Ll}+/gu)) words.set(w, (words.get(w) ?? 0) + 1);
	return { paragraphs: out, speakers: [...labels].map(([key, label]) => ({ key, name: nameOf(label, words) })) };
}
