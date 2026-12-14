/**
 * The most characters each typed field may hold. The server refuses more; the fields use the same numbers as their
 * `maxlength`, so typing stops there. A whole request is also capped by adapter-node (BODY_SIZE_LIMIT).
 */
export const LIMITS = {
	/** an account's name, and a persona's */
	name: 100,
	personaDescription: 2000,
	/** a character's name is as long as a persona's; its story (biography) */
	characterStory: 10_000,
	/** an attribute set's description, an attribute's description, a credit line, and an attribute's free-form value */
	setDescription: 2000,
	attributeDescription: 1000,
	credit: 1000,
	attributeText: 2000,
	/** a web address, such as a persona's picture */
	address: 2048,
	comment: 20_000,
	paragraph: 200_000,
	paragraphTitle: 500,
	paragraphDescription: 5000,
	/** a section's heading, with its leading "#"s */
	section: 2000,
	linkageTitle: 500,
	linkageDescription: 5000,
	regionTitle: 500,
	regionDescription: 5000
};

/**
 * A name made fit to keep and to put in an email: one line, no control or text-direction characters, and no longer
 * than a name may be.
 * @param {unknown} name
 */
export const cleanName = (name) =>
	[...String(name ?? '').replace(/[\p{Cc}\s\u202A-\u202E\u2066-\u2069]+/gu, ' ').trim()].slice(0, LIMITS.name).join('');
