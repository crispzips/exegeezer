import { error, json } from '@sveltejs/kit';
import { acceptCorrespondence, endCorrespondence, requestCorrespondence, withdrawCorrespondence } from '#lib/server/correspondence.js';

/** `{ action }` with the user in the address: 'request', 'withdraw', 'accept', or 'end' (which also declines and withdraws). */
export async function POST({ locals, params, request }) {
	if (!locals.user) error(401, 'Sign in to correspond');
	const me = locals.user.id;
	const action = (await request.json().catch(() => null))?.action;
	if (action === 'request') {
		if (!(await requestCorrespondence(me, params.id))) error(404, 'No such user.');
	} else if (action === 'accept') {
		if (!(await acceptCorrespondence(me, params.id))) error(404, 'That request is no longer waiting.');
	} else if (action === 'withdraw') await withdrawCorrespondence(me, params.id);
	else if (action === 'end') await endCorrespondence(me, params.id);
	else error(400, 'Nothing was asked.');
	return json({ ok: true });
}
