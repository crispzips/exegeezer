// Dev-only: example non-linear texts (beadwork) for Geezer2, showing what beadwork can do:
//   - one beadwork for each tessellation, each with every kind of paragraph bubble and text bubble, every kind of
//     linkage, a bead with all its neighbors, unlinked and corner-touching beads, and detached beads;
//   - one beadwork for each status a text can have, a fork, an empty board and a lone bead;
//   - the linear texts the text bubbles stand for.
// Geezer3 edits the three showcases (and so has placed a private text of their own, which Geezer2 sees as
// Confidential); Geezer4 co-authors one.
//   node scripts/seed-texticians-beadwork.mjs
// Run seed-texticians.mjs and import-thema.mjs first. Everything is a plain test label: no AI-written content. Safe to
// re-run: every row has a fixed id, and a text that is there already is left alone. Refuses to touch any database that
// isn't on localhost.
import { createHash } from 'node:crypto';
import dotenv from 'dotenv';
import postgres from 'postgres';
import { adjacent, neighbors, placeKey } from '../src/lib/tiling.js';

dotenv.config();
const { DATABASE_URL } = process.env;
const host = new URL(DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host))
	throw new Error(`Refusing: database host "${host}" is not local`);

/** the same id for the same key on every run */
const idFor = (key) => {
	const h = createHash('sha256').update(`exegeezer-seed-beadwork:${key}`).digest('hex');
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const OWNER = 2;
const EDITOR = 3;
const CO_AUTHOR = 4;
const emailOf = (n) => `execgeezer+user${n}@gmail.com`;

const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY);

const DETAILS = [
	{
		source: 'Test source',
		sourceUrl: 'https://example.test/bubble-test-text',
		title: 'Bubble test text: published, three authors',
		author: 'Test source author',
		license: 'Test license',
		rights: 'Test rights statement'
	}
];

// ---------------------------------------------------------------------------
// The linear texts that text bubbles stand for
// ---------------------------------------------------------------------------

const LINEAR = {
	published: {
		title: 'Bubble test text: published, three authors',
		by: [OWNER, EDITOR, CO_AUTHOR],
		status: 'published',
		visibility: 'public',
		publishedAt: ago(400),
		details: DETAILS
	},
	unpublished: {
		title: 'Bubble test text: unpublished, so no date',
		by: [OWNER],
		status: 'draft',
		visibility: 'public'
	},
	longTitle: {
		title: `Bubble test text with a very long title, ${'and more title, '.repeat(8)}to its end`,
		by: [CO_AUTHOR],
		status: 'published',
		visibility: 'public',
		publishedAt: ago(30)
	},
	confidential: {
		title: 'Bubble test text: private to Geezer3',
		by: [EDITOR],
		status: 'draft',
		visibility: 'private'
	},
	recanted: {
		title: 'Bubble test text: recanted',
		by: [OWNER, CO_AUTHOR],
		status: 'recanted',
		visibility: 'public',
		publishedAt: ago(200)
	},
	burned: {
		title: 'Bubble test text: burned before publication',
		by: [OWNER],
		status: 'burned',
		repressedFrom: 'draft',
		visibility: 'public'
	}
};

// ---------------------------------------------------------------------------
// The beads and linkages the showcases are given, in the order they are laid out from the middle
// ---------------------------------------------------------------------------

const long = 'This test sentence goes on past the edge of its tile. '.repeat(40).trim();

/** a paragraph bubble's `{ body, title, description }`, or `{ bubble }`: the key of the text it stands for */
const showcaseBeads = (code, otherShowcase) => [
	{
		title: 'Middle bead',
		body: `Test bead ${code}: the first, at the origin. Every side is shared.`
	},
	{ body: `Test bead ${code}: words only.` },
	{ title: 'Title and words', body: `Test bead ${code}.` },
	{ bubble: 'published' },
	{ title: 'A title with no words', body: '' },
	{
		body: `Test bead ${code}: words with a description. Open it to read.`,
		description: `Test description ${code}.`
	},
	{
		title: 'All three',
		body: `Test bead ${code}: title, words and description.`,
		description: `Test description ${code}, the longer one. ${'Test sentence. '.repeat(12)}`.trim()
	},
	{ bubble: 'unpublished' },
	{ body: '' },
	{ title: 'Overflowing', body: `Test bead ${code}. ${long}` },
	{ body: `Test line 1\nTest line 2\n\nTest line 4` },
	{ load: 0 },
	{ bubble: otherShowcase },
	{ bubble: 'confidential' },
	{ bubble: 'recanted' },
	{ bubble: 'burned' },
	{ bubble: 'longTitle' },
	{ bubble: 'status-published' }
];

const SHOWCASE_LINKAGES = [
	{
		title: 'Linkage with everything',
		description: 'Test linkage description: title, tags and a direction one way.',
		direction: 'ab',
		tags: 3
	},
	{ title: 'The other way', direction: 'ba' },
	{ title: 'Both ways', direction: 'both' },
	{},
	{ title: 'Title only' },
	{ description: 'Test linkage description, with no title.' },
	{ tags: 5 },
	{ direction: 'ab' },
	{ title: 'Tagged, both ways', direction: 'both', tags: 2 }
];

/** places filled outwards from the middle, nearest first, passing over those left empty */
function cluster(tessellation, count, holes = []) {
	const skip = new Set(holes.map(placeKey));
	const places = [{ q: 0, r: 0 }];
	const seen = new Set([placeKey(places[0])]);
	for (let k = 0; places.length < count; k++) {
		for (const n of neighbors(tessellation, places[k])) {
			if (places.length >= count || seen.has(placeKey(n)) || skip.has(placeKey(n))) continue;
			seen.add(placeKey(n));
			places.push(n);
		}
	}
	return places;
}

/**
 * Where each showcase's detached beads go: a linked pair and a lone bead, sharing no side with the rest; and a place
 * left empty inside the cluster.
 */
const SHOWCASES = {
	triadic: {
		code: 'TRI',
		other: 'showcase-hexadic',
		by: [OWNER],
		holes: [{ q: 3, r: 0 }],
		pair: [
			{ q: 9, r: 0 },
			{ q: 10, r: 0 }
		],
		lone: { q: -9, r: -3 }
	},
	tetradic: {
		code: 'TET',
		other: 'showcase-triadic',
		by: [OWNER, CO_AUTHOR],
		holes: [{ q: 1, r: 1 }],
		pair: [
			{ q: 6, r: 0 },
			{ q: 6, r: 1 }
		],
		lone: { q: -5, r: -3 }
	},
	hexadic: {
		code: 'HEX',
		other: 'showcase-tetradic',
		by: [OWNER],
		holes: [{ q: 2, r: -1 }],
		pair: [
			{ q: 5, r: -2 },
			{ q: 6, r: -2 }
		],
		lone: { q: -5, r: 1 }
	}
};

function showcase(tessellation) {
	const s = SHOWCASES[tessellation];
	const content = showcaseBeads(s.code, s.other);
	const places = cluster(tessellation, content.length, s.holes);
	const beads = content.map((b, i) => ({ ...places[i], ...b }));
	// side by side, in the order laid out: the middle's sides come first
	const sides = [];
	for (let a = 0; a < beads.length; a++)
		for (let b = a + 1; b < beads.length; b++)
			if (adjacent(tessellation, beads[a], beads[b])) sides.push([a, b]);
	// every side of the middle is linked; further out every other side is, so that unlinked neighbors show too
	const middle = sides.filter(([a]) => a === 0);
	const outer = sides.filter(([a], i) => a !== 0 && i % 2 === 0);
	const linkages = [...middle, ...outer]
		.slice(0, SHOWCASE_LINKAGES.length)
		.map(([a, b], i) => ({ a, b, ...SHOWCASE_LINKAGES[i] }));
	const first = beads.length;
	beads.push(
		{ ...s.pair[0], title: 'Detached pair', body: `Test bead ${s.code}: detached, linked.` },
		{ ...s.pair[1], body: `Test bead ${s.code}: its only neighbor.` },
		{ ...s.lone, title: 'Detached', body: `Test bead ${s.code}: no neighbors, so no linkage.` }
	);
	linkages.push({ a: first, b: first + 1, title: 'A linkage off on its own', direction: 'both' });
	return {
		key: `showcase-${tessellation}`,
		title: `Beadwork test: every property, ${tessellation}`,
		description: `Test beadwork description: every kind of bead and linkage, in ${tessellation} tiles.`,
		tessellation,
		by: s.by,
		editors: [EDITOR],
		status: 'draft',
		visibility: 'public',
		tags: 5,
		details: DETAILS,
		beads,
		linkages
	};
}

// ---------------------------------------------------------------------------
// One small beadwork for each status, and the odd cases
// ---------------------------------------------------------------------------

function small(key, title, tessellation, head) {
	const places = cluster(tessellation, 4);
	return {
		key,
		title: `Beadwork test: ${title}`,
		description: `Test beadwork description: ${title}.`,
		tessellation,
		by: [OWNER],
		editors: [],
		tags: 3,
		beads: [
			{ ...places[0], title: 'Middle bead', body: `Test bead: ${title}.` },
			{ ...places[1], body: 'Test bead: words only.' },
			{
				...places[2],
				title: 'Second title',
				body: 'Test bead.',
				description: 'Test description.'
			},
			{ ...places[3], bubble: 'published' }
		],
		linkages: [
			{ a: 0, b: 1, title: `Linkage in the ${title}`, direction: 'ab', tags: 2 },
			{ a: 0, b: 2, direction: 'both' }
		],
		...head
	};
}

const STATUSES = [
	small('status-draft', 'draft, private', 'triadic', { status: 'draft', visibility: 'private' }),
	small('status-scribble', 'scribble', 'tetradic', { status: 'scribble', visibility: 'private' }),
	small('status-manuscript', 'manuscript, circulated to Geezer3', 'hexadic', {
		status: 'manuscript',
		visibility: 'private',
		circulatedAt: ago(5),
		sharedWith: [EDITOR]
	}),
	small('status-review', 'under review', 'triadic', {
		status: 'under review',
		visibility: 'public'
	}),
	small('status-sealed', 'sealed', 'tetradic', {
		status: 'sealed',
		visibility: 'private',
		publishAt: ago(-365)
	}),
	small('status-published', 'published', 'hexadic', {
		status: 'published',
		visibility: 'public',
		publishedAt: ago(100)
	}),
	small('status-recanted', 'recanted', 'tetradic', {
		status: 'recanted',
		visibility: 'public',
		publishedAt: ago(150)
	}),
	small('status-burned', 'burned', 'hexadic', {
		status: 'burned',
		visibility: 'public',
		publishedAt: ago(250)
	})
];

/** a private draft with the same beads and linkages as the published one; a fork copies no linkage tags */
const published = STATUSES.find((t) => t.key === 'status-published');
const FORK = {
	...published,
	key: 'fork',
	title: `COPYOF--${published.title}`,
	status: 'draft',
	visibility: 'private',
	publishedAt: null,
	tags: 0,
	linkages: published.linkages.map((l) => ({ ...l, tags: 0 })),
	forkOf: published.key
};

const BEADWORKS = [
	showcase('triadic'),
	showcase('tetradic'),
	showcase('hexadic'),
	...STATUSES,
	FORK,
	small('empty', 'empty board', 'triadic', {
		status: 'draft',
		visibility: 'private',
		beads: [],
		linkages: [],
		tags: 0
	}),
	small('lone', 'a lone first bead', 'hexadic', {
		status: 'draft',
		visibility: 'private',
		beads: [{ q: 0, r: 0, title: 'The first bead', body: 'Test bead: the only one.' }],
		linkages: [],
		tags: 0
	})
];

// burning removes a beadwork's text bubbles, blanks its paragraphs and erases what its linkages say
for (const t of BEADWORKS.filter((t) => t.status === 'burned')) {
	t.beads = t.beads.filter((b) => !b.bubble).map(({ q, r }) => ({ q, r, body: '' }));
	t.linkages = t.linkages.map(({ a, b }) => ({ a, b }));
}

// the app's own rules, checked before anything is written
for (const t of BEADWORKS) {
	if (new Set(t.beads.map(placeKey)).size !== t.beads.length)
		throw new Error(`${t.key}: two beads at one place`);
	if (t.beads.length && placeKey(t.beads[0]) !== '0,0')
		throw new Error(`${t.key}: the first bead isn't in the middle`);
	for (const l of t.linkages)
		if (!adjacent(t.tessellation, t.beads[l.a], t.beads[l.b]))
			throw new Error(`${t.key}: linked beads ${l.a} and ${l.b} share no side`);
}

// ---------------------------------------------------------------------------

const sql = postgres(DATABASE_URL, { onnotice: () => {} });
try {
	await sql.begin(async (sql) => {
		/** each account's id, "self" persona and the name that persona is shown by */
		const people = {};
		for (const n of [OWNER, EDITOR, CO_AUTHOR]) {
			const [p] = await sql`
				select u.id, p.id as persona, coalesce(nullif(u.name, ''), p.name) as name
				from "user" u
				join user_persona up on up.user_id = u.id and up.is_self
				join persona p on p.id = up.persona_id
				where u.email = ${emailOf(n)}`;
			if (!p) throw new Error(`Geezer${n} is missing (run seed-texticians.mjs first)`);
			people[n] = p;
		}
		const owner = people[OWNER];

		// tags: the same few of Thema's broader headings on every run
		const tags = await sql`
			select t.id from tag t
			join tag_set_tag m on m.tag_id = t.id
			join tag_set s on s.id = m.tag_set_id and s.key = 'thema'
			where length(m.code) <= 3
			order by md5('beadwork ' || t.name) limit 40`;
		if (tags.length < 40) throw new Error('Too few Thema tags: run import-thema.mjs first');
		let nextTag = 0;
		const tag = async (table, column, id, count) => {
			if (!count) return;
			await sql`insert into tag_set (kind, owner_id, name) values ('personal', ${owner.id}, 'My tags') on conflict do nothing`;
			for (let i = 0; i < count; i++) {
				const tagId = tags[nextTag++ % tags.length].id;
				await sql`insert into ${sql(table)} ${sql({ [column]: id, tag_id: tagId, user_id: owner.id })} on conflict do nothing`;
			}
		};

		const textId = (key) => idFor(`text:${key}`);
		const all = [...Object.entries(LINEAR).map(([key, t]) => ({ key, ...t })), ...BEADWORKS];
		const there = new Set(
			(await sql`select id from text where id in ${sql(all.map((t) => textId(t.key)))}`).map(
				(r) => r.id
			)
		);
		const fresh = all.filter((t) => !there.has(textId(t.key)));

		// every text first, so that bubbles can stand for texts in any order (two showcases hold each other)
		for (const t of fresh) {
			const repressed = t.status === 'recanted' || t.status === 'burned';
			const holder = people[t.by[0]];
			await sql`insert into text ${sql({
				id: textId(t.key),
				user_id: holder.id,
				persona_id: holder.persona,
				title: t.title.slice(0, 200),
				description: t.description ?? null,
				tessellation: t.tessellation ?? null,
				production_status: t.status,
				visibility: t.visibility,
				comment_policy: 'authors',
				published_at: t.publishedAt ?? null,
				publish_at: t.publishAt ?? null,
				circulated_at: t.circulatedAt ?? null,
				repressed_from: t.repressedFrom ?? null,
				repressed_authors: repressed ? sql.json(t.by.map((n) => people[n].name)) : null
			})}`;
			for (const [position, n] of t.by.entries())
				await sql`insert into text_author (text_id, persona_id, position) values (${textId(t.key)}, ${people[n].persona}, ${position})`;
			for (const n of t.editors ?? [])
				await sql`insert into text_editor (text_id, persona_id) values (${textId(t.key)}, ${people[n].persona})`;
			for (const n of t.sharedWith ?? [])
				await sql`insert into text_share (text_id, user_id, privilege) values (${textId(t.key)}, ${people[n].id}, 'read')`;
			if (t.forkOf)
				await sql`insert into text_fork (text_id, forked_from) values (${textId(t.key)}, ${textId(t.forkOf)}) on conflict do nothing`;
		}

		// the linear texts' words: a section of three paragraphs each (blank where burned)
		const linearWords = (key, i) => `Test paragraph ${i + 1} of the "${key}" bubble test text.`;
		for (const t of fresh.filter((t) => !t.tessellation)) {
			const burned = t.status === 'burned';
			const section = idFor(`section:${t.key}`);
			await sql`insert into section (id, title) values (${section}, ${burned ? '' : 'Test section'})`;
			await sql`insert into text_item (text_id, position, section_id, level) values (${textId(t.key)}, 0, ${section}, 1)`;
			for (let i = 0; i < 3; i++) {
				const id = idFor(`paragraph:${t.key}-${i}`);
				await sql`insert into paragraph (id, body) values (${id}, ${burned ? '' : linearWords(t.key, i)})`;
				await sql`insert into text_item (text_id, position, paragraph_id) values (${textId(t.key)}, ${i + 1}, ${id})`;
			}
			if (t.details)
				await sql`update text set imported_details = ${sql.json(t.details)} where id = ${textId(t.key)}`;
		}

		for (const t of fresh.filter((t) => t.tessellation)) {
			const id = textId(t.key);
			const beadId = (i) => idFor(`bead:${t.key}-${i}`);
			let position = 0;
			for (const [i, b] of t.beads.entries()) {
				if (b.bubble) {
					await sql`insert into bead (id, text_id, q, r, bubbled_text_id) values (${beadId(i)}, ${id}, ${b.q}, ${b.r}, ${textId(b.bubble)})`;
					continue;
				}
				// a loaded bead is a copy of a paragraph of the published text, whose imported details come with it
				const loaded = b.load !== undefined;
				const paragraph = idFor(`paragraph:${t.key}-bead-${i}`);
				const body = loaded ? linearWords('published', b.load) : b.body;
				await sql`insert into paragraph (id, body, title, description) values (${paragraph}, ${body}, ${b.title || null}, ${b.description ?? null})`;
				await sql`insert into text_item (text_id, position, paragraph_id) values (${id}, ${position++}, ${paragraph})`;
				await sql`insert into bead (id, text_id, q, r, paragraph_id) values (${beadId(i)}, ${id}, ${b.q}, ${b.r}, ${paragraph})`;
				if (loaded && t.details)
					await sql`update text set imported_details = ${sql.json(t.details)} where id = ${id}`;
			}
			for (const [i, l] of t.linkages.entries()) {
				// a linkage's direction is told from the bead whose id sorts first: `ab` here means from `l.a` to `l.b`
				const swapped = beadId(l.a) > beadId(l.b);
				const [a, b] = swapped ? [beadId(l.b), beadId(l.a)] : [beadId(l.a), beadId(l.b)];
				const direction = swapped
					? ({ ab: 'ba', ba: 'ab' }[l.direction] ?? l.direction)
					: l.direction;
				const linkage = idFor(`linkage:${t.key}-${i}`);
				await sql`insert into linkage (id, text_id, bead_a, bead_b, title, description, direction)
					values (${linkage}, ${id}, ${a}, ${b}, ${l.title ?? null}, ${l.description ?? null}, ${direction ?? 'none'})`;
				await tag('linkage_tag', 'linkage_id', linkage, l.tags);
			}
			await tag('text_tag', 'text_id', id, t.tags);
		}

		const count = (list) => list.reduce((n, t) => n + t, 0);
		const made = fresh.filter((t) => t.tessellation);
		console.log(
			`${made.length} beadworks (${count(made.map((t) => t.beads.length))} beads, ${count(made.map((t) => t.linkages.length))} linkages) and ${fresh.length - made.length} linear texts made; ${there.size} texts were there already`
		);
	});
} finally {
	await sql.end();
}
