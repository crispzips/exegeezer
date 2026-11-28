// Loads an export of IsisCB authority records (the Isis Bibliography of the History of Science) as a global tag set.
//   node scripts/import-isiscb.mjs geography path/to/export.csv
//   node scripts/import-isiscb.mjs concepts path/to/export.csv
// Takes a CSV with the columns Record ID, Name, Description, Attributes and Linked Data, and any others besides. Safe
// to re-run, and that is how to bring in a newer export. All columns are kept: the Record ID as the tag's code in the
// set, the Description as its notes, and every column of every record in `records`.
// There is one tag of each name, so a record uses a tag that already has its name: one from another global set keeps
// its spelling (Thema's must not be altered); one a user typed takes this spelling. Records of one name share a tag,
// and the most cited of them gives its code and spelling.
// A concept linked to one citation or none is left out, and taken out if an earlier run put it in (records of one name
// are counted together). Its tag goes too, unless another set has it or it is on something.
// A record the file no longer has is listed and left alone.
// IsisCB data is licensed CC BY-NC 4.0 (https://stagingisis.isiscb.org/isis/about): it is to be credited wherever its
// tags are shown, and not used commercially.
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import dotenv from 'dotenv';
import postgres from 'postgres';
import { APOSTROPHES, cleanTagName, matchForm } from '../src/lib/tagNames.js';

dotenv.config();

const SETS = {
	concepts: {
		key: 'isiscb-concepts',
		name: 'Isis Bibliography Concepts',
		description: 'The subjects of the Isis Bibliography of the History of Science.'
	},
	geography: {
		key: 'isiscb-geography',
		name: 'Isis Bibliography Geography',
		description: 'The places of the Isis Bibliography of the History of Science.'
	}
};
// the columns that must be there
const COLUMNS = ['Record ID', 'Name', 'Description', 'Attributes', 'Linked Data'];
// concepts are chosen by how many citations they have, so their file must count them
if (process.argv[2] === 'concepts') COLUMNS.push('Related Citations Count');
// the columns that list several things, and what each thing in them begins with
const LISTS = { Attributes: 'AttributeID', 'Linked Data': 'LinkedData_ID' };

const [which, path] = process.argv.slice(2);
if (!Object.hasOwn(SETS, which ?? '') || !path) {
	console.error(
		`Usage: node scripts/import-isiscb.mjs ${Object.keys(SETS).join('|')} path/to/export.csv`
	);
	process.exit(1);
}

/** @returns {string[][]} the rows of a CSV file */
function parseCsv(source) {
	const rows = [];
	let row = [];
	let cell = '';
	let quoted = false;
	for (let i = 0; i < source.length; i++) {
		const c = source[i];
		if (quoted) {
			if (c !== '"') cell += c;
			else if (source[i + 1] === '"') cell += source[++i];
			else quoted = false;
		} else if (c === '"') quoted = true;
		else if (c === ',') {
			row.push(cell);
			cell = '';
		} else if (c === '\n' || c === '\r') {
			if (c === '\r' && source[i + 1] === '\n') i++;
			rows.push([...row, cell]);
			row = [];
			cell = '';
		} else cell += c;
	}
	if (quoted) throw new Error('The file ends inside a quoted cell');
	if (cell || row.length) rows.push([...row, cell]);
	return rows;
}

/**
 * A cell listing several things: 'Key value || Key value // Key value || Key value'.
 * Throws rather than drop or garble anything: what it returns writes back as the cell exactly.
 */
function parseList(cell, firstKey) {
	if (!cell) return [];
	const items = cell.split(' // ').map((part) =>
		part.split(' || ').map((field) => {
			const space = field.indexOf(' ');
			return space < 0 ? [field, ''] : [field.slice(0, space), field.slice(space + 1)];
		})
	);
	const back = items.map((f) => f.map(([k, v]) => `${k} ${v}`).join(' || ')).join(' // ');
	const odd = items.some(
		(f) => f[0][0] !== firstKey || new Set(f.map(([k]) => k)).size !== f.length
	);
	if (back !== cell || odd) throw new Error(`A cell could not be read: ${cell.slice(0, 200)}`);
	return items.map((f) => Object.fromEntries(f));
}

const source = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
const [header, ...rows] = parseCsv(source);
if (
	!COLUMNS.every((c) => header?.includes(c)) ||
	new Set(header).size !== header.length ||
	!rows.length
) {
	console.error(`This is not a CSV with the columns ${COLUMNS.join(', ')}: nothing was changed.`);
	process.exit(1);
}
const records = rows.map((row) => {
	const record = Object.fromEntries(header.map((column, i) => [column, row[i]]));
	if (
		row.length !== header.length ||
		!/^CB[A-Z]\d+$/.test(record['Record ID']) ||
		!cleanTagName(record.Name)
	) {
		console.error(`This row is not a whole record: nothing was changed.\n${row.join(',')}`);
		process.exit(1);
	}
	for (const [column, firstKey] of Object.entries(LISTS)) {
		record[column] = parseList(record[column], firstKey);
	}
	return record;
});
const ids = records.map((r) => r['Record ID']);
if (new Set(ids).size !== ids.length) {
	console.error('A Record ID appears twice: nothing was changed.');
	process.exit(1);
}

const cited = (r) => Number(r['Related Citations Count'] ?? 0);
const nameOf = (r) => matchForm(cleanTagName(r.Name));
const citations = new Map();
for (const r of records) citations.set(nameOf(r), (citations.get(nameOf(r)) ?? 0) + cited(r));
const wanted = which === 'concepts' ? records.filter((r) => citations.get(nameOf(r)) > 1) : records;

const set = {
	kind: 'global',
	...SETS[which],
	// (the export's date, which its file name begins with)
	version: /^\d{4}-\d{2}-\d{2}/.exec(basename(path))?.[0] ?? null,
	source_url: 'https://data.isiscb.org/',
	license_url: 'https://creativecommons.org/licenses/by-nc/4.0/',
	attribution: 'IsisCB data, Isis Bibliography of the History of Science (CC BY-NC 4.0)'
};

const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
const chunks = (list, size = 1000) =>
	Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
		list.slice(i * size, (i + 1) * size)
	);
try {
	// (the app's search for tags like the one being typed uses it)
	await sql`create extension if not exists pg_trgm`;
	await sql.begin(async (tx) => {
		// what a name is compared as, as in `tag.match_name`
		const form = (name) =>
			tx`lower(translate(${name}, ${APOSTROPHES}, ${"'".repeat(APOSTROPHES.length)}))`;

		// a record belongs to one of these sets, so this catches a file given as the wrong one
		const [elsewhere] = await tx`
			select s.name, count(*)::int as n
			from tag_set s
			join tag_set_tag m on m.tag_set_id = s.id
			cross join lateral jsonb_array_elements(m.records) r
			where s.key in ${tx(Object.values(SETS).map((s) => s.key))} and s.key <> ${set.key}
				and r->>'Record ID' in ${tx(ids)}
			group by s.name`;
		if (elsewhere) {
			throw new Error(
				`${elsewhere.n} of these records are already in ${elsewhere.name}, so this looks like the wrong file: nothing was changed`
			);
		}

		const [{ id: setId }] = await tx`
			insert into tag_set ${tx(set)}
			on conflict (key) do update set ${tx(set)}, updated_at = now()
			returning id`;

		// a tag for every name, using those that exist
		const names = wanted.map((r) => ({ id: r['Record ID'], name: cleanTagName(r.Name) }));
		for (const part of chunks(names)) {
			await tx`insert into tag ${tx(part.map((n) => ({ name: n.name })))} on conflict do nothing`;
		}
		const found = await tx`
			select i.id as record, tag.id as tag_id, tag.imported
			from jsonb_to_recordset(${tx.json(names)}) as i(id text, name text)
			join tag on tag.match_name = ${form(tx`i.name`)}`;
		const tagOf = new Map(found.map((r) => [r.record, r.tag_id]));
		if (tagOf.size !== wanted.length) throw new Error('Not every record was given a tag');

		// records of one name are one place in the set, led by the most cited of them (the first, where the file
		// doesn't count citations)
		const places = [...Map.groupBy(wanted, (r) => tagOf.get(r['Record ID']))].map(
			([tag_id, found]) => {
				const same = found.toSorted((a, b) => cited(b) - cited(a));
				return {
					tag_id,
					code: same[0]['Record ID'],
					notes: [...new Set(same.map((r) => r.Description).filter(Boolean))].join('\n\n') || null,
					records: same
				};
			}
		);

		// a tag just made, or one a user typed, takes the leading record's spelling; imported tags are kept for good
		const typed = new Set(found.filter((r) => !r.imported).map((r) => r.tag_id));
		const spellings = places
			.filter((p) => typed.has(p.tag_id))
			.map((p) => ({ id: p.tag_id, name: cleanTagName(p.records[0].Name) }));
		if (spellings.length) {
			await tx`
				update tag set name = i.name, imported = true
				from jsonb_to_recordset(${tx.json(spellings)}) as i(id uuid, name text)
				where tag.id = i.id`;
		}

		const tagIds = places.map((p) => p.tag_id);
		const removed = await tx`
			delete from tag_set_tag
			where tag_set_id = ${setId} and (tag_id in ${tx(tagIds)} or code in ${tx(ids)})
			returning tag_id`;
		for (const part of chunks(places)) {
			await tx`
				insert into tag_set_tag (tag_set_id, tag_id, code, notes, records)
				select ${setId}, i.tag_id, i.code, i.notes, i.records
				from jsonb_to_recordset(${tx.json(part)})
					as i(tag_id uuid, code text, notes text, records jsonb)`;
		}

		// of the tags taken out for good: one on nothing and in no set is deleted, and one still on something is from
		// here on like any a user made
		const kept = new Set(tagIds);
		const out = removed.map((r) => r.tag_id).filter((id) => !kept.has(id));
		let deleted = 0;
		if (out.length) {
			const noSet = tx`not exists (select 1 from tag_set_tag m where m.tag_id = tag.id)`;
			({ count: deleted } = await tx`
				delete from tag where id in ${tx(out)} and ${noSet}
					and not exists (select 1 from text_tag w where w.tag_id = tag.id)
					and not exists (select 1 from persona_tag w where w.tag_id = tag.id)`);
			await tx`update tag set imported = false where id in ${tx(out)} and ${noSet}`;
		}

		console.log(`${set.name}: ${wanted.length} records, as ${places.length} tags`);
		if (wanted.length < records.length) {
			console.log(`  ${records.length - wanted.length} records left out: fewer than two citations`);
		}
		if (out.length)
			console.log(`  ${out.length} tags taken out of the set, ${deleted} of them deleted`);
		for (const p of places.filter((p) => p.records.length > 1)) {
			console.log(
				`  one tag for ${p.records.map((r) => `${r.Name} (${r['Record ID']})`).join(' and ')}`
			);
		}
		const gone = await tx`
			select code from tag_set_tag where tag_set_id = ${setId} and code not in ${tx(ids)}`;
		if (gone.length) console.log(`Not in this file: ${gone.map((r) => r.code).join(', ')}`);
	});
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
} finally {
	await sql.end();
}
