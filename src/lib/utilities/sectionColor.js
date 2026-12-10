// Solarized accent colours from the theme (src/app.css), in order. Yellow is not among them: it is kept for front and back matter.
export const ACCENTS = ['orange', 'red', 'magenta', 'violet', 'blue', 'cyan', 'green'];

/** the colour of front and back matter, in every view (and of nothing else) */
export const MATTER_COLOR = 'var(--color-yellow)';

/**
 * Colour for a section: the top-level section's accent (cycling through the
 * theme's accents), mixed with black more at each level of nesting. The
 * deepest level present gets the darkest shade (`--hue-floor`, 55% of the
 * accent if the theme doesn't say) and the levels between are evenly
 * interpolated, so the colours shift as levels are added or removed.
 * Without `maxDepth` it steps by `--hue-step` (22%) per level, down to the floor.
 * @param {number} topIndex which top-level section this belongs to
 * @param {number} depth 0 for the top level, 1 for its subsections, ...
 * @param {number} [maxDepth] the deepest level in the text (0 if there is only one)
 */
export function sectionColor(topIndex, depth, maxDepth) {
	const accent = ACCENTS[topIndex % ACCENTS.length];
	const floor = 'var(--hue-floor, 55%)';
	const keep = maxDepth && maxDepth > 0
		? `100% - ${Math.min(depth, maxDepth) / maxDepth} * (100% - ${floor})`
		: `max(${floor}, 100% - ${depth} * var(--hue-step, 22%))`;
	return `color-mix(in srgb, var(--color-${accent}) calc(${keep}), black)`;
}

/**
 * Colour for every section of a tree: top-level sections cycle the accents,
 * deeper ones darken (see `sectionColor`).
 * @param {import('#lib/utilities/buildSections.js').SectionChild[]} tree
 * @returns {Map<string, string>} section id -> colour
 */
export function colorSections(tree) {
	/** @type {Map<string, string>} */
	const map = new Map();
	let top = 0;
	/** @param {import('#lib/utilities/buildSections.js').SectionChild[]} list @param {number} depth @returns {number} */
	function deepest(list, depth) {
		let max = -1;
		for (const node of list) if (node.kind === 'section') max = Math.max(max, depth, deepest(node.children, depth + 1));
		return max;
	}
	const maxDepth = Math.max(deepest(tree, 0), 0);
	/** @param {import('#lib/utilities/buildSections.js').SectionChild[]} list @param {number} topIdx @param {number} depth */
	function walk(list, topIdx, depth) {
		for (const node of list) {
			if (node.kind !== 'section') continue;
			const idx = depth === 0 ? top++ : topIdx;
			map.set(node.id, sectionColor(idx, depth, maxDepth));
			walk(node.children, idx, depth + 1);
		}
	}
	walk(tree, 0, 0);
	return map;
}
