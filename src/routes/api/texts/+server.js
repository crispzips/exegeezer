import { json, error } from '@sveltejs/kit';
import { createText, isRallyStyle, isVisibility, listTexts, parseImportedDetails, parseItems, tooLong } from '#lib/server/texts.js';
import { jsonOf } from '#lib/server/reply.js';

/** The requester's texts, most recently changed first. */
export async function GET({ locals }) {
	if (!locals.user) error(401, 'Sign in to use your texts');
	return json(await listTexts(locals));
}

/** Create a text from `{ title?, visibility, items, importedDetails? }` (visibility is required: 'private' or 'public'; it starts as a draft); responds with its `id` and `version`. `rallyStyle` (optional) is its default rally type. */
export async function POST({ request, locals }) {
	if (!locals.user) error(401, 'Sign in to use your texts');
	const body = await jsonOf(request, 'This text is too large to save.');
	const items = parseItems(body?.items);
	if (!items) error(400, 'items must be a list of { id, text, level }');
	const long = tooLong(items);
	if (long) error(400, long);
	if (!isVisibility(body.visibility)) error(400, "visibility must be 'private' or 'public'");
	// every text has a title
	const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
	if (!title) error(400, 'A text needs a title');
	const importedDetails = parseImportedDetails(body.importedDetails);
	if (!importedDetails) error(400, 'importedDetails must be a list of entries with short text fields');
	const created = await createText(locals, title, items, body.visibility, isRallyStyle(body.rallyStyle) ? body.rallyStyle : null, importedDetails);
	if (!created) error(400, "Some of that content belongs to someone else's text");
	return json(created, { status: 201 });
}
