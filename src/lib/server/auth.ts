import {
	ORIGIN,
	BETTER_AUTH_SECRET,
	GOOGLE_CLIENT_ID,
	GOOGLE_CLIENT_SECRET,
} from '$app/env/private';

import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { count, isNull } from 'drizzle-orm';
import { sendEmail } from '#lib/server/email.ts';
import { verificationEmail } from '#lib/server/verificationEmail.js';
import { after, before, tidyNewUser } from '#lib/server/authGuards.js';
import { mayMail } from '#lib/server/authLimits.js';
import { CLIENT_ADDRESS_HEADER } from '#lib/server/clientAddress.js';
import { db } from '#lib/server/db/index.js';
import { text_, user } from '#lib/server/db/schema.js';
import { ensureSelfPersona } from '#lib/server/personae.js';
import { beforeAccountDelete } from '#lib/server/repression.js';
import { NEW_ACCOUNT } from '#lib/landing.js';

export const auth = betterAuth({
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'pg' }),
	// the address the app puts on each request (hooks.server.js): X-Forwarded-For could be set by anyone
	advanced: { ipAddress: { ipAddressHeaders: [CLIENT_ADDRESS_HEADER] } },
	emailAndPassword: { enabled: true, requireEmailVerification: true },
	emailVerification: {
		sendOnSignUp: true,
		sendOnSignIn: true,
		autoSignInAfterVerification: true,
		// better-auth builds the link; after clicking it the new account lands on its profile, signed in
		sendVerificationEmail: async ({ user, url }) => {
			const link = url.replace(/callbackURL=[^&]*/, 'callbackURL=' + encodeURIComponent(NEW_ACCOUNT));
			// skipped without saying so, so the answer is the same however often it is asked
			if (!mayMail(user.email)) return console.warn('[email] too many verification emails asked for; none sent');
			sendEmail({ to: user.email, ...verificationEmail(user.name, link) }).catch((e) => console.error('[email] failed to send verification email:', e.message));
		}
	},
	socialProviders: {
		google: { 
            clientId: GOOGLE_CLIENT_ID as string, 
            clientSecret: GOOGLE_CLIENT_SECRET as string, 
        }, 
	},
	// limits on how often signing in and up may be tried, and checks on what an account may be named (see authGuards.js)
	hooks: { before, after },
	databaseHooks: {
		user: {
			delete: {
				// deleting an account would delete the texts saved under it: shared ones move to another owner, unpublished
				// ones are destroyed with their commentaries, and publications stay in the database
				before: async (gone) => {
					await beforeAccountDelete(gone.id);
				}
			},
			create: {
				before: async (made) => ({ data: tidyNewUser(made) }),
				// every account (email or Google sign-up) starts with the persona "self";
				// the very first account also adopts every text saved before accounts existed
				after: async (created) => {
					await ensureSelfPersona(created.id);
					const [{ n }] = await db.select({ n: count() }).from(user);
					if (n === 1) await db.update(text_).set({ userId: created.id }).where(isNull(text_.userId));
				}
			}
		}
	},
	plugins: [
		// admins (role 'admin') can switch into any other account, to test as them; admin accounts too (The Exegeezer is one)
		admin({ impersonationSessionDuration: 60 * 60 * 8, allowImpersonatingAdmins: true }),
		sveltekitCookies(getRequestEvent) // make sure this is the last plugin in the array
	]
});
