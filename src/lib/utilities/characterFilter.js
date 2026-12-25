/**
 * The paragraphs that the chosen characters speak, under the headings they fall under (a heading with none of theirs is left
 * out). With no one chosen, the whole list.
 * @template {{ level?: number, characterId?: string | null }} P
 * @param {P[]} list paragraphs and headings in the text's order
 * @param {string[]} only character ids
 * @returns {P[]}
 */
export function onlyCharacters(list, only) {
	if (!only.length) return list;
	/** @type {P[]} */
	const out = [];
	/** the headings not yet written out, outermost first @type {P[]} */
	let over = [];
	for (const p of list) {
		const level = p.level ?? 0;
		if (level > 0) {
			over = [...over.filter((h) => (h.level ?? 0) < level), p];
		} else if (p.characterId && only.includes(p.characterId)) {
			out.push(...over, p);
			over = [];
		}
	}
	return out;
}
