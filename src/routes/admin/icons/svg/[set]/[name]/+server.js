import { error } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.js';
import { svg } from '#lib/server/iconSets.js';

/** One Tabler or Lucide icon as an svg (`?pack=filled` for Tabler's filled style), for the admin page's Icons tab. */
export const GET = async ({ locals, params, url }) => {
	requireAdmin(locals);
	const source = await svg(params.set, params.name, url.searchParams.get('pack') ?? 'basic');
	if (!source) error(404, 'No such icon.');
	return new Response(source, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'private, max-age=86400' } });
};
