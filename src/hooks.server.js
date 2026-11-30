import { building } from '$app/env';
import { auth } from '#lib/server/auth.ts';
import { CLIENT_ADDRESS_HEADER, addressOf } from '#lib/server/clientAddress.js';
import { overLimit } from '#lib/server/bodyLimit.js';
import { publishDue } from '#lib/server/sealed.js';
import { svelteKitHandler } from 'better-auth/svelte-kit';

/** @type {import('@sveltejs/kit/hooks').Handle} */ const handleBetterAuth = async ({
	event,
	resolve
}) => {
	// better-auth reads the client's address from this header: for its own limiter and for session records. It is set
	// here from the connection, replacing anything the client sent, so it can't be made up
	event.request.headers.set(CLIENT_ADDRESS_HEADER, addressOf(event));

	// sealed texts whose time has come are published first (a failure here fails no request)
	if (!building) await publishDue().catch((e) => console.error('Publishing sealed texts failed', e));

	const session = await auth.api.getSession({ headers: event.request.headers });

	if (session) {
		event.locals.session = session.session;
		event.locals.user = session.user;
	}

	return svelteKitHandler({ event, resolve, auth, building });
};

/** Set on every response the app makes. The Content-Security-Policy for pages is in vite.config.js. */
const SECURITY_HEADERS = {
	// a file is only what its type says it is
	'x-content-type-options': 'nosniff',
	// no other site may show the app in a frame (for browsers that don't read the policy's frame-ancestors)
	'x-frame-options': 'DENY',
	// other sites learn at most which site a visitor came from, never which page
	'referrer-policy': 'strict-origin-when-cross-origin',
	'permissions-policy': 'camera=(), microphone=(), geolocation=()'
};

/** @type {import('@sveltejs/kit/hooks').Handle} */
const addSecurityHeaders = async (input) => {
	const { request, url } = input.event;
	const response = overLimit(request, url.pathname) ?? (await handleBetterAuth(input));
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
	return response;
};

export /** @type {import('@sveltejs/kit/hooks').Handle} */ const handle = addSecurityHeaders;
