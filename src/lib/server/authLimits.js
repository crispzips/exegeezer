/**
 * How often signing in, signing up and sending confirmation email may be tried.
 */
import { DAY, HOUR, MINUTE, clientKey, take } from './rateLimit.js';

const QUARTER = 15 * MINUTE;

export const TOO_MANY = 'Too many attempts. Wait a while, then try again.';

/** @param {unknown} email */
const address = (email) => String(email ?? '').trim().toLowerCase().slice(0, 320);

/**
 * Password sign-ins (correct ones are given back). One client may try one account only a few times; a client, and an
 * account tried from many clients, have wider limits.
 * @param {string} ip @param {unknown} email
 */
export const signInRules = (ip, email) => [
	{ key: `signin:${clientKey(ip)}:${address(email)}`, max: 10, windowMs: QUARTER },
	{ key: `signin-client:${clientKey(ip)}`, max: 50, windowMs: QUARTER },
	{ key: `signin-account:${address(email)}`, max: 100, windowMs: HOUR }
];

/** New accounts from one client (each sends an email). @param {string} ip */
export const signUpRules = (ip) => [{ key: `signup:${clientKey(ip)}`, max: 10, windowMs: HOUR }];

/** Asking for the confirmation email again. @param {string} ip */
export const resendRules = (ip) => [{ key: `resend:${clientKey(ip)}`, max: 10, windowMs: HOUR }];

/**
 * Whether one more confirmation email may go to this address, counting it if so. However it was asked for, an address
 * gets only a few; all together stay well under what Gmail lets an account send.
 * @param {string} email
 */
export const mayMail = (email) =>
	take([
		{ key: `mail:${address(email)}`, max: 3, windowMs: QUARTER },
		{ key: `mail-day:${address(email)}`, max: 10, windowMs: DAY },
		{ key: 'mail-all:hour', max: 100, windowMs: HOUR },
		{ key: 'mail-all:day', max: 400, windowMs: DAY }
	]);
