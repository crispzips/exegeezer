// What belongs to The Exegeezer (the app's own account: see server/exegeezer.js), as the rows of the search page's Authority table: its texts,
// commentaries, personae, characters and tags, together, each row saying what kind of thing it is.

/**
 * @typedef {'text' | 'commentary' | 'persona' | 'character' | 'tag'} HeldKind
 * @typedef {{ id: string, name: string }[]} Named
 * @typedef {{
 *   key: string, kind: HeldKind, id: string, name: string, detail: string, people: string[], tags: { id: string, name: string, global: boolean }[],
 *   createdAt: string, status: string, visibility: string, year: number | null, uses: number, set: string
 * }} HeldRow
 * (`set`: for a tag, the global tag set it is in ('' for any other); `people`: the authors of a text, the personae a character belongs to, a persona's own name; `uses`: for a tag, the work it is on: of a global tag, all of it, of any other, The Exegeezer's)
 */

/** the kinds, in the order the table's filter and its summary give them, each with the words for one and for many */
export const KINDS = /** @type {const} */ ([
	{ kind: 'text', one: 'text', many: 'texts' },
	{ kind: 'commentary', one: 'commentary', many: 'commentaries' },
	{ kind: 'persona', one: 'persona', many: 'personae' },
	{ kind: 'character', one: 'character', many: 'characters' },
	{ kind: 'tag', one: 'tag', many: 'tags' }
]);

/** @param {HeldKind} kind */
export const kindName = (kind) => KINDS.find((k) => k.kind === kind)?.one ?? kind;

/**
 * Everything of The Exegeezer's that is listed on the search page.
 * @param {{
 *   exegeezer: string | null, personaIds: string[],
 *   texts: { id: string, title: string, type: string, authors: string[], userIds: string[], tags: { id: string, name: string, global: boolean }[], createdAt: string,
 *     productionStatus: string, visibility: string, year?: number | null, referent?: { title: string | null } }[],
 *   personae: { id: string, name: string, description: string | null, createdAt: string, tags: { id: string, name: string, global: boolean }[], texts: unknown[] }[],
 *   characters: { id: string, name: string, story: string | null, createdAt: string, tags: { id: string, name: string, global: boolean }[], personae: Named, texts: unknown[] }[],
 *   usedTags: { id: string, name: string, textIds: string[], commentaryIds: string[], personaIds: string[], characterIds: string[] }[],
 *   globalTags: { id: string, name: string, set: string }[]
 * }} from the lists the search page has: `exegeezer` is The Exegeezer's account, `personaIds` the personae that are its (authority personae, and its own)
 * @returns {HeldRow[]}
 */
export function heldRows({ exegeezer, personaIds, texts, personae, characters, usedTags, globalTags }) {
	if (!exegeezer) return [];
	const held = new Set(personaIds);
	/** @type {HeldRow[]} */
	const rows = [];
	const heldWork = new Set();

	for (const t of texts) {
		if (!t.userIds.includes(exegeezer)) continue;
		heldWork.add(t.id);
		const commentary = t.type === 'commentary';
		rows.push({
			key: `${commentary ? 'commentary' : 'text'}:${t.id}`,
			kind: commentary ? 'commentary' : 'text',
			id: t.id,
			name: t.title,
			detail: commentary ? (t.referent?.title ? `on ${t.referent.title}` : '') : t.authors.join(', '),
			people: t.authors,
			tags: t.tags,
			createdAt: t.createdAt,
			status: t.productionStatus,
			visibility: t.visibility,
			year: t.year ?? null,
			uses: 0,
			set: ''
		});
	}
	for (const p of personae) {
		if (!held.has(p.id)) continue;
		heldWork.add(p.id);
		rows.push({ key: `persona:${p.id}`, kind: 'persona', id: p.id, name: p.name, detail: p.description ?? '', people: [p.name], tags: p.tags, createdAt: p.createdAt, status: '', visibility: '', year: null, uses: p.texts.length, set: '' });
	}
	for (const c of characters) {
		if (!c.personae.some((p) => held.has(p.id))) continue;
		heldWork.add(c.id);
		rows.push({ key: `character:${c.id}`, kind: 'character', id: c.id, name: c.name, detail: c.story ?? '', people: c.personae.map((p) => p.name), tags: c.tags, createdAt: c.createdAt, status: '', visibility: '', year: null, uses: c.texts.length, set: '' });
	}
	// the tags of the global (authoritative) sets are The Exegeezer's, used or not; any other tag is where it is on any of the above (neither keeps a date)
	const sets = new Map(globalTags.map((g) => [g.id, g.set]));
	const used = new Map(usedTags.map((t) => [t.id, t]));
	const worksOf = (/** @type {typeof usedTags[number]} */ t) => [...t.textIds, ...t.commentaryIds, ...t.personaIds, ...t.characterIds];
	for (const g of globalTags) {
		const u = used.get(g.id);
		rows.push({ key: `tag:${g.id}`, kind: 'tag', id: g.id, name: g.name, detail: g.set, people: [], tags: [], createdAt: '', status: '', visibility: '', year: null, uses: u ? worksOf(u).length : 0, set: g.set });
	}
	for (const tag of usedTags) {
		if (sets.has(tag.id)) continue;
		const on = worksOf(tag).filter((id) => heldWork.has(id));
		if (!on.length) continue;
		rows.push({ key: `tag:${tag.id}`, kind: 'tag', id: tag.id, name: tag.name, detail: '', people: [], tags: [], createdAt: '', status: '', visibility: '', year: null, uses: on.length, set: '' });
	}
	return rows;
}
