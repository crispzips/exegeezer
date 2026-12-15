// The words of Boxicons' icon names, for the admin page's Icons search. A name like `ArrowLeftCircle` is split into its words; `alt` (Boxicons' mark for
// "another drawing of the same thing") is ignored altogether. Some words are STOPWORDS: they are still found by what is typed (they are in the name), but
// they are never given synonyms or keywords of their own, since they only say how an icon is drawn or where it points ("left", "stroke", "circle").

/** @type {Record<string, string[]>} */
export const STOPWORD_GROUPS = {
	direction: ['up', 'down', 'left', 'right', 'top', 'bottom', 'center', 'start', 'end', 'in', 'out', 'to', 'from', 'between', 'forward', 'back', 'next', 'previous', 'first', 'last', 'horizontal', 'vertical', 'diagonal', 'cw', 'ccw', 'inside', 'outer'],
	variant: ['stroke', 'half', 'big', 'wide', 'quarter', 'dashed', 'rounded', 'round', 'narrow', 'small', 'large', 'medium', 'low', 'full', 'single', 'line', 'lines', 'fill', 'outline'],
	numbers: ['one', 'two', 'three', 'x', 'a', 'b', 'c', 's', 't', 'p', 'v', 'z'],
	operators: ['equal', 'slash', 'less', 'than', 'not', 'no'],
	connectives: ['of', 'at', 'on'],
	shapes: ['circle', 'circles', 'square', 'triangle', 'rectangle', 'hexagon', 'octagon', 'pentagon']
};

export const STOPWORDS = new Set(Object.values(STOPWORD_GROUPS).flat());

/**
 * The words of an icon's name, lower case, without `alt`: `GlassesAlt` is "glasses"; `ArrowLeftCircle` is arrow, left, circle; `Chart2` is chart, 2.
 * @param {string} name
 * @returns {string[]}
 */
export const wordsOf = (name) =>
	name
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
		.replace(/([A-Za-z])(\d)/g, '$1 $2')
		.replace(/(\d)([A-Za-z])/g, '$1 $2')
		.toLowerCase()
		.split(/[\s-]+/)
		.filter((w) => w && w !== 'alt');

/** whether a word gets synonyms and keywords: not a stopword, not a number */
export const expandable = (/** @type {string} */ word) => !STOPWORDS.has(word) && !/^\d+$/.test(word);
