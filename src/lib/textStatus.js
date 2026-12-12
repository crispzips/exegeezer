/**
 * How far along a text is. New texts are drafts, and stay so until they are circulated (shared with chosen users and
 * groups), which makes them manuscripts, or published. Circulating is something done to a private text, not a status of
 * it. Only a public text is published, but making a text public doesn't publish it: any other status can be public. A published, public text (a publication) can later be repressed: recanted or
 * burned. Those two are set by repressing, never chosen from a list.
 *
 * A text held as a bead (in anybody's beadwork) can't be deleted, nor can one with a commentary that can't be. It can
 * be recanted or burned instead, published or not, public or private.
 *
 * A sealed text is one set with a time at which it is published, by itself (server/sealed.js), becoming public if it
 * wasn't. It is a status of texts not yet published: a publication or palimpsest can't be sealed. Sealing is one-way:
 * nobody can edit a sealed text (its words, title and description stay as they are) or unseal it, and its time can't be
 * changed. Its distillates are sealed with it (server/distillates.js): none can be added, changed or deleted, and all of
 * them are published with it. All that can become of it is publication, at its time, or deletion.
 */
export const PRODUCTION_STATUSES = ['draft', 'scribble', 'manuscript', 'under review', 'published', 'recanted', 'burned', 'sealed', 'pre-import'];
/**
 * A pre-import text is one found in an outside library and previewed in Superscript, saved under the user previewing
 * it, private and unchangeable. Claiming it makes it an ordinary draft; if it is not claimed in that session, or its
 * tab is closed, it is thrown away. It is never chosen from a list, and appears in none of the user's lists.
 */
export const PRE_IMPORT = 'pre-import';
export const DEFAULT_PRODUCTION_STATUS = 'draft';
/**
 * The statuses a text's settings can choose among. Which of "draft" and "manuscript" is one of them depends on whether
 * the text has ever been circulated. @param {boolean} circulated
 */
export const choosableStatuses = (circulated) => [circulated ? 'manuscript' : 'draft', 'scribble', 'under review', 'sealed', 'published'];

/** Who can see a text. Chosen by the user when the text is created. */
export const VISIBILITIES = ['private', 'public'];

/** What someone a text is circulated to may do with it. Neither lets them edit it. */
export const PRIVILEGES = ['read', 'comment'];

/**
 * Who may comment on a text, from most to least restrictive. Each level includes the ones before it:
 * authors only; authors and those they invite; plus anyone who asks and is approved; anyone at all.
 * (Those a text was circulated to with comment privileges count as invited; editors are with the authors.)
 */
export const COMMENT_POLICIES = ['authors', 'invitation', 'request', 'anyone'];
export const DEFAULT_COMMENT_POLICY = 'authors';
export const COMMENT_POLICY_LABELS = /** @type {Record<string, string>} */ ({
	authors: 'Authors only',
	invitation: 'Authors and by invitation',
	request: 'Authors, by invitation, and by request',
	anyone: 'Anyone'
});

/** @typedef {{ productionStatus: string, visibility: string, type?: string }} Standing */

/** A publication: public and published. It is never deleted. @param {Standing} t */
export const isPublication = (t) => t.visibility === 'public' && t.productionStatus === 'published';

/** A palimpsest: what is left of a repressed text. Its head (metadata) and tail (commentaries) remain. @param {Standing} t */
export const isPalimpsest = (t) => t.productionStatus === 'recanted' || t.productionStatus === 'burned';

/**
 * Whether a text has entered the public record: it is a publication, or a public palimpsest of one.
 * @param {Standing & { repressedFrom?: string | null }} t
 */
export const wasPublished = (t) => t.visibility === 'public' && (t.productionStatus === 'published' || (isPalimpsest(t) && (t.repressedFrom ?? 'published') === 'published'));

/** A publication or a palimpsest: it is kept for good, and can't be deleted. @param {Standing} t */
export const isPermanent = (t) => isPublication(t) || isPalimpsest(t);

/** A text only being previewed, not yet claimed. @param {Standing} t */
export const isPreImport = (t) => t.productionStatus === PRE_IMPORT;

/** A sealed text (a commentary on one has the status too, but isn't itself sealed). @param {Standing} t */
export const isSealed = (t) => t.productionStatus === 'sealed' && t.type !== 'commentary';

/**
 * Whether a text's words can't be changed. A publication, palimpsest or sealed text is locked. A published commentary is
 * not locked as a whole: each of its public paragraphs is, and the rest stay open (until the commentary itself is
 * repressed). A commentary on a sealed text stays open.
 * @param {Standing} t
 */
export const isLocked = (t) => (t.type === 'commentary' ? isPalimpsest(t) : isPermanent(t) || isSealed(t) || isPreImport(t));

export const LOCKED_MESSAGE = "A published, public text can't be altered. It can only be repressed.";
export const SEALED_MESSAGE = "A sealed text can't be edited.";
/** why a locked text is locked @param {Standing} t */
export const lockedMessage = (t) => (isSealed(t) ? SEALED_MESSAGE : isPreImport(t) ? PRE_IMPORT_MESSAGE : LOCKED_MESSAGE);
export const PRE_IMPORT_MESSAGE = 'A text being previewed can be changed only once you claim it.';
export const UNSEAL_MESSAGE = "A sealed text can't be unsealed.";
export const SEALED_TIME_MESSAGE = "A sealed text is published at the time it was sealed with. That time can't be changed.";
export const SEALED_DISTILLATE_MESSAGE = "A sealed text's distillates are sealed with it: they can't be added, changed or deleted.";
/** what someone about to seal a text is asked @param {string} when */
export const sealWarning = (when) => `Sealing can't be undone: nobody can edit or unseal this text or change its time, and its distillates are sealed with it, though it can be deleted until it is published. On ${when} it is published and made public, with all its distillates, and can then never be deleted, only recanted or burned. Seal it?`;
export const PUBLIC_MEMORY_MESSAGE = "A public comment on a published text has entered public memory: it can't be changed, hidden or deleted.";

/** "A", "A and B", "A, B, and C" @param {string[]} names */
export const joinNames = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`);

/** "Paul Vieth's", "A and B's", "A, B, and C's": the authors, possessive (no authors: "Anonymous's") @param {string[]} names */
export const possessiveNames = (names) => `${joinNames(names.length ? names : ['Anonymous'])}'s`;

/** The name a new commentary is given: "Commentary on <authors>'s <title>" @param {string[]} authors @param {string} title */
export const commentaryTitle = (authors, title) => `Commentary on ${possessiveNames(authors)} ${title}`.slice(0, 200);
