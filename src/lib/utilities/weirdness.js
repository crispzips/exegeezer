/**
 * How weird a word is, for Reference mode's Rare words submode: the slider's 0 to 100 sets the place in the frequency list (see
 * wordFrequencies.js) past which a word counts as weird, on a log scale: 1,000 at 0, 10,000 at 50, and at 100 the 100,000 that are
 * listed, so that only a word in no list is weird.
 */
export const DEFAULT_WEIRDNESS = 60;

/** @param {number} weirdness 0 to 100 */
export const threshold = (weirdness) => Math.round(10 ** (3 + (2 * weirdness) / 100));

/** a word's place and the word, as the lookup gives them: "23456|gossamer" (place 0: in no list) @param {string} key */
export function parseKey(key) {
	const [rank, ...word] = key.split('|');
	return { rank: Number(rank), word: word.join('|') };
}

/** whether a word of this key is weird at this setting @param {string} key @param {number} weirdness */
export function isWeird(key, weirdness) {
	const { rank } = parseKey(key);
	return rank === 0 || rank > threshold(weirdness);
}
