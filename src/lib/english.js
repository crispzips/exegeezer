// Showing a name or title in a language other than English with its English after it, in parentheses: "Ἰλιάς (Iliad)".
// The English is kept beside the original (titleEnglish, nameEnglish; see server/english.js); where there is none, the original shows alone.

/**
 * @param {string | null | undefined} original
 * @param {string | null | undefined} english
 */
export const withEnglish = (original, english) => (original && english && english !== original ? `${original} (${english})` : (original ?? ''));

/**
 * A text as the search page's tables list it: its title and its authors each followed by their English.
 * @template {{ title: string, titleEnglish?: string | null, author?: string | null, authors?: string[], authorsEnglish?: (string | null)[], referent?: { title: string | null, titleEnglish?: string | null } }} T
 * @param {T} t
 * @returns {T}
 */
export function textInEnglish(t) {
	const authors = t.authors?.map((a, i) => withEnglish(a, t.authorsEnglish?.[i]));
	return {
		...t,
		title: withEnglish(t.title, t.titleEnglish),
		...(authors ? { authors, author: authors.length ? authors.join(', ') : (t.author ?? null) } : {}),
		...(t.referent ? { referent: { ...t.referent, title: t.referent.title === null ? null : withEnglish(t.referent.title, t.referent.titleEnglish) } } : {})
	};
}

/**
 * A persona as the search page's tables list it: its name, and the titles of the texts it wrote, with their English.
 * @template {{ name: string, nameEnglish?: string | null, texts: { title: string, titleEnglish?: string | null }[] }} P
 * @param {P} p
 * @returns {P}
 */
export const personaInEnglish = (p) => ({ ...p, name: withEnglish(p.name, p.nameEnglish), texts: p.texts.map((t) => ({ ...t, title: withEnglish(t.title, t.titleEnglish) })) });
