import { cleanName } from '#lib/limits.js';

/** @param {string} s */
const escapeHtml = (s) =>
	s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * What the email asking a new account to confirm its address says. The name is whatever the person signing up typed,
 * so it is escaped in the HTML.
 * @param {unknown} name
 * @param {string} link built by better-auth
 */
export function verificationEmail(name, link) {
	const who = cleanName(name);
	return {
		subject: 'Confirm your Exegeezer account',
		text: `Hi ${who},\n\nConfirm your email to finish setting up Exegeezer:\n${link}\n\nIf you didn't sign up, ignore this message.`,
		html: `<p>Hi ${escapeHtml(who)},</p><p><a href="${escapeHtml(link)}">Confirm your email</a> to finish setting up Exegeezer.</p><p>If you didn't sign up, ignore this message.</p>`
	};
}
