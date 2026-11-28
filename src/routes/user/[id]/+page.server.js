import { error, redirect } from '@sveltejs/kit';
import { userPage } from '#lib/server/community.js';
import { correspondenceOf } from '#lib/server/correspondence.js';

export const load = async ({ locals, params }) => {
	if (!locals.user) redirect(302, '/login');
	if (params.id === locals.user.id) redirect(302, '/profile');
	const found = await userPage(params.id, locals.user.id);
	if (!found) error(404, 'No such user');
	// where the viewer stands with this user: their email address comes with it only once they correspond
	const correspondence = (await correspondenceOf(locals.user.id)).find((c) => c.userId === params.id) ?? null;
	return { ...found, correspondence };
};
