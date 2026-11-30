import { json } from '@sveltejs/kit';
import { bubbleChoices } from '#lib/server/beadwork.js';
import { signedIn } from '#lib/server/reply.js';

/** The texts that could be made text bubbles of: `?for=<beadwork>&q=<part of a title>`. With `&linear`, those a paragraph bead could be taken from. */
export async function GET({ url, locals }) {
	signedIn(locals);
	return json(await bubbleChoices(locals, url.searchParams.get('for') ?? '', url.searchParams.get('q') ?? '', url.searchParams.has('linear')));
}
