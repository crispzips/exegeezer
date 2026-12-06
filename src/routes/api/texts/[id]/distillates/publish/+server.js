import { json } from '@sveltejs/kit';
import { publishDistillates } from '#lib/server/distillates.js';
import { bodyOf, signedIn } from '#lib/server/reply.js';

/** Publish some of a published text's distillates (its authors only), for good: `{ distillateIds }`. */
export async function POST({ params, request, locals }) {
	signedIn(locals);
	const body = await bodyOf(request);
	const result = await publishDistillates(params.id, locals, body.distillateIds);
	if (!result.ok) return json({ message: result.message }, { status: result.status });
	return json({ published: result.published });
}
