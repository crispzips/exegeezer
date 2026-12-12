import { json, error } from '@sveltejs/kit';
import { PRE_IMPORT } from '#lib/textStatus.js';
import { createText, isRallyStyle, sweepPreImports, isVisibility, listTexts, parseImportedDetails, parseItems, tooLong } from '#lib/server/texts.js';
import { jsonOf } from '#lib/server/reply.js';
import { isTessellation } from '#lib/tiling.js';
import { CONFLICT_MESSAGE, textLicense } from '#lib/licenses.js';

/** The requester's texts, most recently changed first. */
export async function GET({ locals }) {
	if (!locals.user) error(401, 'Sign in to use your texts');
	return json(await listTexts(locals));
}

/** Create a text from `{ title?, visibility, items, importedDetails? }` (`status: 'pre-import'` makes one found in an outside library, to be previewed: private, unchangeable, and thrown away unless claimed; visibility is required: 'private' or 'public'; it starts as a draft); responds with its `id` and `version`. `rallyStyle` (optional) is its default rally type. `tessellation` (optional) makes it a beadwork, for good; it starts with no items. */
export async function POST({ request, locals }) {
	if (!locals.user) error(401, 'Sign in to use your texts');
	const body = await jsonOf(request, 'This text is too large to save.');
	const items = parseItems(body?.items);
	if (!items) error(400, 'items must be a list of { id, text, level }');
	const long = tooLong(items);
	if (long) error(400, long);
	const preImport = body.status === PRE_IMPORT;
	if (body.status !== undefined && !preImport) error(400, "status can only be 'pre-import'");
	if (preImport && body.tessellation) error(400, 'A beadwork is never previewed');
	if (!preImport && !isVisibility(body.visibility)) error(400, "visibility must be 'private' or 'public'");
	// every text has a title
	const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
	if (!title) error(400, 'A text needs a title');
	const importedDetails = parseImportedDetails(body.importedDetails);
	if (!importedDetails) error(400, 'importedDetails must be a list of entries with short text fields');
	if (textLicense(importedDetails).conflict) error(409, CONFLICT_MESSAGE);
	const tessellation = body.tessellation ?? null;
	if (tessellation !== null && !isTessellation(tessellation)) error(400, "tessellation must be 'triadic', 'tetradic' or 'hexadic'");
	if (tessellation && items.length) error(400, 'A beadwork starts with no items');
	if (preImport) await sweepPreImports();
	const created = await createText(locals, title, items, preImport ? 'private' : body.visibility, isRallyStyle(body.rallyStyle) ? body.rallyStyle : null, importedDetails, tessellation, preImport);
	if (!created) error(400, "Some of that content belongs to someone else's text");
	return json(created, { status: 201 });
}
