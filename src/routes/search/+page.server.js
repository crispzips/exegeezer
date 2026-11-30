import { redirect } from '@sveltejs/kit';
import { everything } from '#lib/server/admin.js';

// for now every signed-in user is given the lists an admin has, without private texts or circulation (groups included),
// and without anyone's email address, role or whether their email is confirmed
export const load = async ({ locals }) => {
	if (!locals.user) redirect(302, '/login');
	const { users, circulated, groups, ...lists } = await everything(locals.user.id, { publicOnly: true });
	return { ...lists, users: users.map(({ email, emailVerified, admin, ...u }) => u) };
};
