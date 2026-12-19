/** the theme's accent hues, which a text's characters are coloured with */
export const CHARACTER_HUES = ['violet', 'blue', 'cyan', 'green', 'yellow', 'orange', 'red', 'magenta'];

/**
 * Each character's hue in a text: the same wherever the characters show (the characters window, the waterfall), whatever order
 * they are shown in. They are dealt the hues in turn by prominence (the most paragraphs spoken first, ties by name), so the
 * most prominent characters have different hues, and the colours change only when the text's speeches do.
 * @param {{ id: string, name: string, speeches: number }[]} characters
 * @returns {Map<string, string>} the hue's name by character id
 */
export function characterHues(characters) {
	const ranked = [...characters].sort((a, b) => b.speeches - a.speeches || a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
	return new Map(ranked.map((c, i) => [c.id, CHARACTER_HUES[i % CHARACTER_HUES.length]]));
}
