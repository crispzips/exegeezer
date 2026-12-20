import { json, error } from '@sveltejs/kit';
import { LOCKED_MESSAGE, PUBLIC_MEMORY_MESSAGE, SEALED_MESSAGE, isPermanent } from '#lib/textStatus.js';
import { isRallyStyle, loadText, parseImportedDetails, parseSave, saveText, setRallyStyle } from '#lib/server/texts.js';
import { PARAGRAPH_LOCKED_MESSAGE } from '#lib/server/paragraphs.js';
import { standing } from '#lib/server/access.js';
import { propose } from '#lib/server/consent.js';
import { jsonOf, reply, signedIn } from '#lib/server/reply.js';

/** A text with its paragraphs and sections arranged in order, as the requester may read it. */
export async function GET({ params, locals }) {
	signedIn(locals);
	const text = await loadText(params.id, locals);
	if (!text) error(404, 'No such text');
	return json(text);
}

/**
 * Save changes to a text's contents: `{ base, save, put, splices, count, addImportedDetails? }`. `base` is the version
 * of the text they were made against, `save` an id for this save (see `saveText`), `put`, `splices` and `count` the
 * changes (see `itemChanges.js`), and addImportedDetails the details of texts just imported into it, added to its own.
 * Responds with the new `version`; 412 when the text has changed since `base`, and nothing is written. Its settings
 * change through `properties`.
 */
export async function PUT({ params, request, locals }) {
	signedIn(locals);
	const body = await jsonOf(request, 'This change is too large to save.');
	// a page loaded before saves held only changes sends the whole list
	if (body?.items) error(400, 'This page is out of date. Reload it to go on saving.');
	const save = parseSave(body);
	if (!save) error(400, 'A save must be { base, save, put, splices, count }');
	const addDetails = parseImportedDetails(body.addImportedDetails);
	if (!addDetails) error(400, 'addImportedDetails must be a list of entries with short text fields');
	const saved = await saveText(params.id, locals, save, addDetails);
	if (saved === 'stale') error(412, 'This text has been changed somewhere else since this page read it.');
	if (saved === 'locked') error(409, LOCKED_MESSAGE);
	if (saved === 'sealed') error(409, SEALED_MESSAGE);
	if (saved === 'memory') error(409, PUBLIC_MEMORY_MESSAGE);
	if (saved === 'paragraph') error(409, PARAGRAPH_LOCKED_MESSAGE);
	if (saved === 'foreign') error(400, "Some of that content belongs to someone else's text");
	if (!saved) error(404, 'No such text');
	if ('problem' in saved) {
		// (paragraphs several authors must agree to delete: the ids go with the answer)
		if (saved.consent) return json({ message: saved.problem, consent: saved.consent }, { status: 409 });
		error(400, saved.problem);
	}
	return json(saved);
}

/** Give a text its default rally type: `{ rallyStyle }`. */
export async function PATCH({ params, request, locals }) {
	signedIn(locals);
	const body = await request.json().catch(() => null);
	if (!isRallyStyle(body?.rallyStyle)) error(400, 'invalid rallyStyle');
	const set = await setRallyStyle(params.id, locals, body.rallyStyle);
	if (set === 'locked') error(409, LOCKED_MESSAGE);
	if (set === 'sealed') error(409, SEALED_MESSAGE);
	if (!set) error(404, 'No such text');
	return json({ ok: true });
}

/** Delete a text that was never published: all of it goes, commentaries too. A publication can only be repressed. */
export async function DELETE({ params, locals }) {
	const uid = signedIn(locals);
	const s = await standing(uid, params.id);
	if (!s?.read) error(404, 'No such text');
	if (isPermanent(s.row)) error(409, LOCKED_MESSAGE);
	return reply(await propose(uid, { action: 'delete', textId: params.id }));
}
