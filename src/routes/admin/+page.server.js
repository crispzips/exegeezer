import { redirect } from '@sveltejs/kit';
import { everything, requireAdmin } from '#lib/server/admin.js';

export const load = async ({ locals }) => {
	if (!locals.user) redirect(302, '/login');
	requireAdmin(locals);
	return everything(locals.user.id);
};
