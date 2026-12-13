// Dev-only: creates (once) the account called The Exegeezer, the app's own superuser and repository of texts
// (src/lib/server/exegeezer.js). It is an admin; its email is confirmed directly (no inbox is read).
//   node scripts/seed-the-exegeezer.mjs
// Needs the dev server running at ORIGIN. Refuses to touch any database that isn't on localhost.
// A random password is written to .env.exegeezer (gitignored) when the account is made; this script never prints it.
// Change it, or sign in another way, as the account's owner.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import dotenv from 'dotenv';
import postgres from 'postgres';

dotenv.config();
const { DATABASE_URL, ORIGIN } = process.env;
const host = new URL(DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error(`Refusing: database host "${host}" is not local`);

const file = '.env.exegeezer';
const EMAIL = 'execgeezer+the@gmail.com'; // keep in step with EXEGEEZER_EMAIL in src/lib/server/exegeezer.js
if (!existsSync(file)) writeFileSync(file, `EXEGEEZER_EMAIL=${EMAIL}\nEXEGEEZER_PASSWORD=${randomBytes(18).toString('base64url')}\n`, { mode: 0o600 });
const creds = dotenv.parse(readFileSync(file));

const sql = postgres(DATABASE_URL);
try {
	const [existing] = await sql`select id from "user" where email = ${EMAIL}`;
	if (!existing) {
		const res = await fetch(`${ORIGIN}/api/auth/sign-up/email`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: ORIGIN },
			body: JSON.stringify({ email: EMAIL, password: creds.EXEGEEZER_PASSWORD, name: 'The Exegeezer' })
		});
		if (!res.ok) throw new Error(`Sign-up failed: ${res.status} ${await res.text()}`);
	}
	await sql`update "user" set email_verified = true, role = 'admin' where email = ${EMAIL}`;
	console.log(`The Exegeezer is ready (${EMAIL}); ${existing ? 'it already existed' : `its password is in ${file}`}`);
} finally {
	await sql.end();
}
