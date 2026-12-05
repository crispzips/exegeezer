import { json, error } from '@sveltejs/kit';
import { addDistillate, deleteDistillate, editDistillate, listDistillates } from '#lib/server/distillates.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

const str = (/** @type {unknown} */ v) => (typeof v === 'string' ? v : '');

/** The distillates on this text's paragraphs and sections: `{ distillates: { [itemId]: Distillate[] } }`. */
export async function GET({ params, locals }) {
	if (!locals.user) error(401, 'Sign in to read distillates');
	const distillates = await listDistillates(params.id, locals);
	if (!distillates) error(404, 'No such text');
	return json({ distillates });
}

/** Distill a paragraph or section of this text (its authors only): `{ itemId, body }`. */
export async function POST({ params, request, locals }) {
	signedIn(locals);
	const body = await bodyOf(request);
	const result = await addDistillate(params.id, locals, str(body.itemId), str(body.body));
	if (!result.ok) return json({ message: result.message }, { status: result.status });
	return json({ distillate: result.distillate }, { status: 201 });
}

/** Change one of the requester's distillates, until it is published: `{ distillateId, body }`. */
export async function PATCH({ request, locals }) {
	signedIn(locals);
	const body = await bodyOf(request);
	const result = await editDistillate(locals, str(body.distillateId), str(body.body));
	if (!result.ok) return json({ message: result.message }, { status: result.status });
	return json({ distillate: result.distillate });
}

/** Delete one of the requester's distillates, until it is published: `{ distillateId }`. */
export async function DELETE({ request, locals }) {
	signedIn(locals);
	const body = await bodyOf(request);
	const result = await deleteDistillate(locals, str(body.distillateId));
	if (!result.ok) return json({ message: result.message }, { status: result.status });
	return json({ ok: true });
}
