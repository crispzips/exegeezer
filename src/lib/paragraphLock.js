/**
 * Whether `personas` may change a paragraph's words: always, while it is unlocked; once locked, only if one of them is
 * assigned to it as an author or editor.
 * @param {{ authors: string[], editors: string[], lockedBy: string | null }} a
 * @param {Set<string>} personas
 */
export function mayChange(a, personas) {
	if (!a.lockedBy) return true;
	return [...a.authors, ...a.editors].some((p) => personas.has(p));
}
