import { fail, redirect } from '@sveltejs/kit';

import { auth } from '#lib/server/auth.ts';
import { APIError } from 'better-auth/api';
import { NEW_ACCOUNT } from '#lib/landing.js';

/** where signing in lands */
const HOME = '/exejeeze';

export const load = (event) => {
	if (event.locals.user) redirect(302, HOME);
	return { signup: event.url.searchParams.get('mode') === 'signup' };
};

/** @param {unknown} error @param {string} fallback */
const message = (error, fallback) => {
	if (!(error instanceof APIError)) return 'Something went wrong. Please try again.';
	// said after any wrong sign-in, so it tells nothing about which accounts there are
	if (error.body?.code === 'INVALID_EMAIL_OR_PASSWORD') return `${error.message}. If you signed up with Google, use “Continue with Google”.`;
	return error.message || fallback;
};
/** @param {unknown} error */
const status = (error) => (!(error instanceof APIError) ? 500 : error.statusCode === 429 ? 429 : 400);

export const actions = {
	signInEmail: async (event) => {
		const formData = await event.request.formData();
		const email = formData.get('email')?.toString().trim() ?? '';
		const password = formData.get('password')?.toString() ?? '';
		if (!email || !password) return fail(400, { message: 'Enter your email and password.', email });
		try {
			await auth.api.signInEmail({ body: { email, password } });
		} catch (error) {
			return fail(status(error), { message: message(error, 'Sign in failed.'), email });
		}
		redirect(302, HOME);
	},
	signUpEmail: async (event) => {
		const formData = await event.request.formData();
		const name = formData.get('name')?.toString().trim() ?? '';
		const email = formData.get('email')?.toString().trim() ?? '';
		const password = formData.get('password')?.toString() ?? '';
		if (!name || !email || !password) return fail(400, { message: 'Enter your name, email and a password.', email, name, signup: true });
		if (password.length < 8) return fail(400, { message: 'Use a password of at least 8 characters.', email, name, signup: true });
		try {
			await auth.api.signUpEmail({ body: { name, email, password, callbackURL: NEW_ACCOUNT } });
		} catch (error) {
			return fail(status(error), { message: message(error, 'Sign up failed.'), email, name, signup: true });
		}
		// email must be confirmed before the account can sign in
		return { step: 'verify', email };
	},
	signInGoogle: async () => {
		const result = await auth.api.signInSocial({ body: { provider: 'google', callbackURL: HOME, newUserCallbackURL: NEW_ACCOUNT } });
		// SvelteKit refuses to leave the site unless the destination is allowed by name
		if (result.url) redirect(302, result.url, { external: ['https://accounts.google.com'] });
		return fail(400, { message: 'Google sign-in is not available right now.' });
	}
};
