// Stores the stock attribute sets (src/lib/stockAttributeSets.js) under The Exegeezer, read-only, with their credit.
//   node scripts/seed-attribute-sets.mjs
// Safe to re-run: a stock set that is already there (by name) is left alone, so characters' values are never lost.
// Needs the tables from scripts/migrate-attribute-sets.sql and The Exegeezer's account.
import dotenv from 'dotenv';
import postgres from 'postgres';
import { STOCK_SETS } from '../src/lib/stockAttributeSets.js';

dotenv.config();
const EMAIL = 'execgeezer+the@gmail.com';
const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
try {
	const [owner] = await sql`select id from "user" where email = ${EMAIL}`;
	if (!owner) throw new Error(`No account for ${EMAIL}: sign it up first.`);
	let made = 0;
	for (const set of STOCK_SETS) {
		const [there] = await sql`select id from attribute_set where stock and name = ${set.name}`;
		if (there) continue;
		await sql.begin(async (tx) => {
			const [row] = await tx`
				insert into attribute_set (owner_id, name, description, stock, source, licence, credit)
				values (${owner.id}, ${set.name}, ${set.description}, true, ${set.source}, ${set.licence}, ${set.credit})
				returning id`;
			let position = 0;
			for (const a of set.attributes) {
				await tx`
					insert into attribute (set_id, name, description, kind, minimum, maximum, position)
					values (${row.id}, ${a.name}, ${a.description ?? null}, ${a.kind}, ${a.minimum ?? null}, ${a.maximum ?? null}, ${position++})`;
			}
		});
		made++;
	}
	console.log(`Stored ${made} stock ${made === 1 ? 'set' : 'sets'} (${STOCK_SETS.length - made} already there)`);
} finally {
	await sql.end();
}
