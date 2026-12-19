import { decodeEntities } from './html.js';

/**
 * What a DraCor play's TEI says about who speaks and who is in the cast, for multivocal texts: each speech (`<sp who="#id">`)
 * has its speaker's id, and the cast list gives each character a role and a description. DraCor's API serves the same cast
 * list as JSON (names, sex, whether it is a group), which `dracor.cast` joins with these.
 */

/** @param {string} s */
const plain = (s) => decodeEntities(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/**
 * Who speaks each speech, in the order of the speeches (the order of the paragraphs that `convertPlay` makes of them).
 * A speech given to several at once ("#a #b") or to no one has an empty list: a paragraph has one character at most.
 * @param {string} xml a whole TEI file
 * @returns {string[][]} the ids of each speech's speakers (without the "#")
 */
export function speechSpeakers(xml) {
	const start = xml.search(/<text[\s>]/);
	const src = start < 0 ? '' : xml.slice(start);
	return [...src.matchAll(/<sp\b([^>]*)>/g)].map((m) => (/\bwho="([^"]*)"/.exec(m[1])?.[1] ?? '').split(/\s+/).filter(Boolean).map((w) => w.replace(/^#/, '')));
}

/**
 * The cast list's entry for each character: its role as the play prints it (which may name more than the character's name,
 * "Solinus, Duke of Ephesus") and its description ("a merchant from Syracuse").
 * @param {string} xml a whole TEI file
 * @returns {Map<string, { role: string, description: string }>} by the character's id
 */
export function castEntries(xml) {
	/** @type {Map<string, { role: string, description: string }>} */
	const entries = new Map();
	for (const m of xml.matchAll(/<castItem\b([^>]*)>([\s\S]*?)<\/castItem>/g)) {
		const id = /\bsameAs="#([^"]*)"/.exec(m[1])?.[1];
		if (!id) continue;
		entries.set(id, { role: plain(/<role\b[^>]*>([\s\S]*?)<\/role>/.exec(m[2])?.[1] ?? ''), description: plain(/<roleDesc\b[^>]*>([\s\S]*?)<\/roleDesc>/.exec(m[2])?.[1] ?? '') });
	}
	return entries;
}

/**
 * Give each speech paragraph of an imported play its character. The speeches are the paragraphs that begin with a bold
 * speaker (what `convertPlay` writes); they are taken in order, and only if there are exactly as many as the file has
 * speeches, since otherwise they cannot be told apart safely.
 * @template {{ text: string, level: number }} P
 * @param {P[]} paragraphs the play's paragraphs and headers, as imported
 * @param {string[][]} speakers from `speechSpeakers`
 * @param {Map<string, string>} characterOf the id the play gives a character -> the character's id here
 * @returns {{ items: (P & { characterId?: string })[], speeches: number, voiced: number, shared: number } | null} null when the counts differ
 */
export function voiceSpeeches(paragraphs, speakers, characterOf) {
	const isSpeech = (/** @type {P} */ p) => p.level === 0 && /^\*\*/.test(p.text);
	const speeches = paragraphs.filter(isSpeech).length;
	if (speeches !== speakers.length) return null;
	let n = 0;
	let voiced = 0;
	let shared = 0;
	const items = paragraphs.map((p) => {
		if (!isSpeech(p)) return p;
		const who = speakers[n++];
		if (who.length > 1) shared++;
		const characterId = who.length === 1 ? characterOf.get(who[0]) : undefined;
		if (!characterId) return p;
		voiced++;
		return { ...p, characterId };
	});
	return { items, speeches, voiced, shared };
}
