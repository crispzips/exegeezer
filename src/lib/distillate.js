/**
 * Distillates. A paragraph or a section can have any number: each its gist in a sentence (a section's in 1 or 3),
 * written by one of the authors of a text that holds it and never by the app. Several authors can each give theirs, and
 * one author can give several, as several interpretations. A distillate has a publication status of its own: publishing
 * a text publishes its distillates only as its publisher chooses (DISTILLATE_CHOICES). Sealing a text seals all its
 * distillates, which are all published at its time. A published or sealed distillate can't be changed or deleted (see
 * server/distillates.js). A comment's distillate (the distillate of a paragraph in a commentary) is the gist of the
 * passage the comment is about, not of the comment itself.
 *
 * @typedef {{ id: string, body: string, author: string, mine: boolean, locked: boolean, sealed: boolean, createdAt: string }} Distillate
 *   as the page gets it: `author` is the persona's name, `mine` whether the requester wrote it (only they may change
 *   it), `locked` whether it can't be changed: it is published, or `sealed` (in a sealed text, to be published with it)
 *
 * What counts as a sentence is decided by sbd (https://github.com/Tessmore/sbd, MIT), a rule-based sentence splitter
 * that knows abbreviations ("Dr.", "et al.", "e.g."). Footnote markers ("…shorthand.[^106] When…") are taken out
 * first: they hide a sentence's end from it.
 *
 * There are two kinds:
 * - a paragraph's distillate is 1 sentence
 * - a section's is 1 or 3 (never 2), whatever its level
 * and no sentence of either is longer than DISTILLATE_SENTENCE_MAX characters.
 */
import sbd from 'sbd';

/** the most characters one sentence of a distillate may have */
export const DISTILLATE_SENTENCE_MAX = 500;

/** how many sentences each kind of distillate may have */
export const DISTILLATE_SENTENCES = {
	paragraph: [1],
	section: [1, 3]
};

/** the most characters a whole distillate may have, checked before it is split */
export const DISTILLATE_MAX = 3 * DISTILLATE_SENTENCE_MAX + 100;

/**
 * What someone publishing a text chooses to do with its distillates: publish them all,
 * none, or choose which in the distillate view. Those not published stay unpublished, to be published later or never.
 */
export const DISTILLATE_CHOICES = ['all', 'none', 'select'];
export const DISTILLATE_CHOICE_LABELS = /** @type {Record<string, string>} */ ({
	all: 'Publish the text and all its distillates',
	none: 'Publish the text with no distillates',
	select: 'Choose which distillates to publish'
});

/** what the distillate field says while it is empty */
export const DISTILLATE_PLACEHOLDER = {
	paragraph: 'Distill this paragraph into one sentence of your own.',
	comment: 'Distill the passage you are commenting on (not your comment) into one sentence of your own.',
	section: 'Distill this section into 1 or 3 sentences of your own.'
};

/** what a commentary's distillate fields explain */
export const COMMENT_DISTILLATE_HELP = "A comment's distillate distills the original text the comment is about, not the comment.";

const FOOTNOTE = /\[\^[^\]\s]+\]/g;

/**
 * The sentences of a piece of writing, by sbd. A line break ends a sentence.
 * @param {string} text
 * @returns {string[]}
 */
export function sentencesOf(text) {
	const plain = text.replace(FOOTNOTE, '').trim();
	if (!plain) return [];
	return sbd
		.sentences(plain, { newline_boundaries: true })
		.map((s) => s.trim())
		.filter(Boolean);
}

/** @param {number[]} counts */
const spell = (counts) => (counts.length === 1 ? 'one sentence' : `${counts.slice(0, -1).join(', ')} or ${counts.at(-1)} sentences`);

/**
 * What is wrong with a distillate, if anything. An empty one is none, which is fine.
 * @param {string | undefined | null} distillate
 * @param {keyof typeof DISTILLATE_SENTENCES} kind
 * @param {string} [whose] what the message calls it ("A comment's"); by default the kind's own
 * @returns {string | null}
 */
export function distillateProblem(distillate, kind, whose = kind === 'paragraph' ? "A paragraph's" : "A section's") {
	if (!distillate?.trim()) return null;
	const counts = DISTILLATE_SENTENCES[kind];
	if (distillate.length > DISTILLATE_MAX) return `A distillate can be at most ${spell(counts)} of up to ${DISTILLATE_SENTENCE_MAX} characters each.`;
	const sentences = sentencesOf(distillate);
	if (!counts.includes(sentences.length)) return `${whose} distillate is ${spell(counts)}; this one has ${sentences.length}.`;
	const long = sentences.findIndex((s) => s.length > DISTILLATE_SENTENCE_MAX);
	if (long >= 0)
		return `Each sentence of a distillate can be at most ${DISTILLATE_SENTENCE_MAX} characters; ${sentences.length > 1 ? `sentence ${long + 1}` : 'this one'} has ${sentences[long].length}.`;
	return null;
}
