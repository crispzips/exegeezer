import { json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.js';
import { iconSets } from '#lib/server/iconSets.js';

/** The Tabler and Lucide icons with their tags, for the admin page's Icons tab. */
export const GET = async ({ locals }) => {
	requireAdmin(locals);
	return json(await iconSets());
};
