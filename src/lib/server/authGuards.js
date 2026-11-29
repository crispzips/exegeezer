/**
 * Checks better-auth runs around its own endpoints. They apply however an endpoint is reached: through the app's form
 * actions (`auth.api.*`, which skips better-auth's own rate limiter) or directly at `/api/auth/*`.
 */
import { getRequestEvent } from '$app/server';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { LIMITS, cleanName } from '#lib/limits.js';
import { isWebAddress } from '#lib/utilities/webAddress.js';
import { TOO_MANY, resendRules, signInRules, signUpRules } from './authLimits.js';
import { addressOf } from './clientAddress.js';
import { giveBack, take } from './rateLimit.js';

const clientAddress = () => addressOf(getRequestEvent());

/** @param {string} message */
const refuse = (message) => new APIError('BAD_REQUEST', { message });

/** The name and picture a person may give their account. @param {Record<string, unknown>} body @param {boolean} nameRequired */
function checkProfile(body, nameRequired) {
	const { name, image } = body;
	if (name !== undefined || nameRequired) {
		if (typeof name !== 'string' || !name.trim()) throw refuse('Enter a name.');
		if (name.trim().length > LIMITS.name) throw refuse(`A name can be at most ${LIMITS.name} characters.`);
	}
	if (image !== undefined && image !== null && image !== '') {
		if (!isWebAddress(image) || String(image).length > LIMITS.address) throw refuse('The image must be a web address starting with http:// or https://.');
	}
}

export const before = createAuthMiddleware(async (ctx) => {
	const body = /** @type {Record<string, unknown>} */ (ctx.body ?? {});
	const limit = (/** @type {import('./rateLimit.js').Rule[]} */ rules) => {
		if (!take(rules)) throw new APIError('TOO_MANY_REQUESTS', { message: TOO_MANY });
	};
	if (ctx.path === '/sign-in/email') limit(signInRules(clientAddress(), body.email));
	else if (ctx.path === '/send-verification-email') limit(resendRules(clientAddress()));
	else if (ctx.path === '/sign-up/email') {
		// what would be refused anyway doesn't count as a new account
		checkProfile(body, true);
		limit(signUpRules(clientAddress()));
	} else if (ctx.path === '/update-user') checkProfile(body, false);
});

export const after = createAuthMiddleware(async (ctx) => {
	if (ctx.path === '/sign-in/email' && ctx.context.newSession) giveBack(signInRules(clientAddress(), ctx.body?.email));
});

/**
 * A new account as it may be stored. This also covers accounts made from Google's details, which are trimmed to fit
 * rather than refused.
 * @template {{ name?: string, image?: string | null }} U
 * @param {U} user
 */
export const tidyNewUser = (user) => ({
	...user,
	name: cleanName(user.name),
	image: user.image && isWebAddress(user.image) && user.image.length <= LIMITS.address ? user.image : null
});
