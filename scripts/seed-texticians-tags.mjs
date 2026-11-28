// Dev-only: tags about two thirds of the seeded accounts' texts, commentaries and personae (Geezer2-10 and Claude
// Test), each with 3-7 tags from the global sets (scripts/import-thema.mjs must have run).
//   node scripts/seed-texticians-tags.mjs
// Which works are tagged, and with what, follows from a fixed pattern, so a second run adds nothing. A work that
// already has tags is left alone. Tags are recorded as applied by the account, as if from its own tag field; on a
// commentary they therefore describe the text it is on. Works that anyone outside these accounts also owns are
// skipped. Refuses to touch any database that isn't on localhost.
import { createHash } from 'node:crypto';
import dotenv from 'dotenv';
import postgres from 'postgres';

dotenv.config();
const { DATABASE_URL } = process.env;
const host = new URL(DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error(`Refusing: database host "${host}" is not local`);

const EMAILS = [...[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `execgeezer+user${n}@gmail.com`), 'claude-test@exegeezer.test'];
// Tags are drawn from a pool this size, so that works and accounts come to share some.
const POOL = 150;

/** a number that looks random but is the same on every run */
const hash = (/** @type {string} */ key) => createHash('sha256').update(key).digest().readUInt32BE(0);
const shuffled = (list, key) => [...list].sort((a, b) => hash(key(a)) - hash(key(b)));

const sql = postgres(DATABASE_URL);
try {
	const users = await sql`select id, email from "user" where email in ${sql(EMAILS)} order by email`;
	if (!users.length) throw new Error('No seeded accounts: run seed-texticians.mjs first');
	const ids = users.map((u) => u.id);

	// the broader headings (short codes) of the global sets
	const headings = await sql`
		select distinct t.id, t.name from tag t
		join tag_set_tag m on m.tag_id = t.id
		join tag_set s on s.id = m.tag_set_id and s.kind = 'global'
		where length(m.code) <= 3`;
	if (headings.length < POOL) throw new Error('Too few global tags: run import-thema.mjs first');
	const pool = shuffled(headings, (t) => `pool ${t.name}`).slice(0, POOL);

	// each text with every account that owns it (see src/lib/server/ownership.js), and the same for personae
	const texts = await sql`
		select t.id, t.title as label, t.type, array_agg(distinct o.user_id) as owners
		from text t join (
			select id as text_id, user_id from text where user_id is not null
			union
			select a.text_id, up.user_id from text_author a join user_persona up on up.persona_id = a.persona_id
		) o on o.text_id = t.id
		group by t.id`;
	const personae = await sql`
		select p.id, p.name as label, array_agg(up.user_id) as owners
		from persona p join user_persona up on up.persona_id = p.id group by p.id`;
	const works = [
		...texts.map((t) => ({ ...t, kind: t.type === 'commentary' ? 'commentary' : 'text' })),
		...personae.map((p) => ({ ...p, kind: 'persona' }))
	]
		.filter((w) => w.owners.every((o) => ids.includes(o)))
		.map((w) => ({ ...w, user: users.find((u) => w.owners.includes(u.id)) }));

	const tally = {};
	for (const u of users) {
		for (const kind of ['text', 'commentary', 'persona']) {
			// (a work's place in the pattern comes from its account and name, which stay the same if the data is reseeded)
			const key = (w) => `${u.email} ${kind} ${w.label}`;
			const mine = shuffled(works.filter((w) => w.user.id === u.id && w.kind === kind), key);
			const chosen = mine.slice(0, Math.round((mine.length * 2) / 3));
			const t = (tally[kind] ??= { works: 0, tagged: 0, added: 0 });
			t.works += mine.length;
			const [table, column] = kind === 'persona' ? ['persona_tag', 'persona_id'] : ['text_tag', 'text_id'];
			for (const w of chosen) {
				const [has] = await sql`select 1 from ${sql(table)} where ${sql(column)} = ${w.id} limit 1`;
				if (!has) {
					const picked = shuffled(pool, (tag) => `${key(w)} ${tag.name}`).slice(0, 3 + (hash(`${key(w)} count`) % 5));
					await sql`
						insert into tag_set (kind, owner_id, name) values ('personal', ${u.id}, 'My tags')
						on conflict do nothing`;
					await sql`insert into ${sql(table)} ${sql(picked.map((tag) => ({ [column]: w.id, tag_id: tag.id, user_id: u.id })))}`;
					t.added += picked.length;
				}
				t.tagged++;
			}
		}
	}
	console.table(tally);
} finally {
	await sql.end();
}
