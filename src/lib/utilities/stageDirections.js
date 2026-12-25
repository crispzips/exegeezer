/**
 * Stage mode's reading of a multivocal play: its paragraphs as a run of "slides", each saying who is on stage, who is heard
 * from offstage, and who has just come on or gone off. The stage directions are the paragraphs with no speaker, and the italics
 * inside a speech (as `convertPlay` writes an imported play). The reading is rudimentary: it follows entrances, exits and voices
 * from offstage, and leaves all other business alone.
 *
 * The rules:
 * - whoever speaks is on stage, unless the speech is marked as from offstage ("within" is the old plays' word for it);
 * - a heading (a new act or scene) clears the stage;
 * - "Enter A, B and C" brings them on; "A exits", "exeunt A and B" takes them off; "all but A exit" and "A remains" leave A;
 * - "He exits" is the last speaker; "They exit" is everyone who says no more in the scene, or else the last two speakers;
 * - an exit inside a speech takes effect on the next slide, after the line is said.
 */

/** @typedef {{ id: string, name: string }} Who */
/** @typedef {{ id: string, text: string, level?: number, characterId?: string }} Paragraph */
/**
 * @typedef {{ id: string, scene: string, speaker: string | null, line: string, offstage: boolean, onstage: string[], enter: string[], exit: string[] }} Slide
 * `speaker` is null for a stage direction; `onstage` is who is on stage while the slide shows.
 */

const OFFSTAGE = /\b(within|off-?stage|from off|without the door)\b/i;
/** a direction that the next speech comes from offstage: "From offstage, Luce speaks", "Within" (not "A cry within") */
const CALLS = /^\W*(?:from )?(?:off-?stage|within)\b|^(?=.*\b(?:speaks|calls|says)\b).*(?:within|off-?stage|from off)\b/i;
const ENTERS = /\b(?:re-?)?enters?\b/i;
const EXITS = /\b(?:exits?|exeunt)\b/i;
const REMAINS = /\b(?:remains?|manet|manent)\b/i;
const CAST_HEADING = /^(characters|dramatis person(ae|æ)|the (persons|characters|actors)\b.*|persons( of the (play|drama))?|cast( of characters)?)\W*$/i;
const RANKS = new Set(['first', 'second', 'third', 'fourth', 'dr', 'doctor', 'lady', 'lord', 'sir', 'master', 'mistress', 'king', 'queen', 'prince', 'princess']);
const SMALL = new Set(['of', 'the', 'and', 'a', 'an', 'to']);

/** @param {string} s */
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** @param {string} s */
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The names each character answers to: its name, the name without a rank ("Pinch" for "Dr. Pinch"), the name without its
 * "of …" ("Dromio", which may then be several characters), and each part of a group's list of names.
 * @param {Who[]} characters
 * @returns {{ alias: string, ids: string[] }[]} longest first, so a full name is found before a part of it
 */
function aliasesOf(characters) {
	/** @type {Map<string, Set<string>>} */
	const full = new Map();
	/** @type {Map<string, Set<string>>} */
	const short = new Map();
	const add = (/** @type {Map<string, Set<string>>} */ map, /** @type {string} */ alias, /** @type {string} */ id) => alias && (map.get(alias) ?? map.set(alias, new Set()).get(alias))?.add(id);
	for (const c of characters) {
		add(full, fold(c.name), c.id);
		for (const part of c.name.split(',')) {
			const words = fold(part).split(' ');
			add(short, words.join(' '), c.id);
			if (words.length > 1 && RANKS.has(words[0])) add(short, words.slice(1).join(' '), c.id);
			const of = words.indexOf('of');
			if (of > 0) add(short, words.slice(0, of).join(' '), c.id);
		}
	}
	// a character's own full name wins over another's part of one
	for (const [alias, ids] of full) short.set(alias, ids);
	return [...short].map(([alias, ids]) => ({ alias, ids: [...ids] })).sort((a, b) => b.alias.length - a.alias.length);
}

/**
 * The characters a phrase names. A name several share ("Dromio") is settled by the "of …" another in the phrase has, then by
 * who is `likely` (on stage for an exit, off it for an entrance); a plural ("the two Dromios") is all of them.
 * @param {string} phrase
 * @param {ReturnType<typeof aliasesOf>} aliases
 * @param {Map<string, string>} names folded full name by id
 * @param {(id: string) => boolean} likely
 */
function named(phrase, aliases, names, likely) {
	let text = ` ${fold(phrase)} `;
	// "Antipholus and Dromio of Syracuse": both are of Syracuse
	text = text.replace(/ (\w+) and (\w+) of (\w+) /g, ' $1 of $3 and $2 of $3 ');
	/** @type {{ at: number, ids: string[], plural: boolean }[]} */
	const found = [];
	for (const { alias, ids } of aliases) {
		const re = new RegExp(` ${escape(alias)}(s?)(?= )`);
		for (let m = re.exec(text); m; m = re.exec(text)) {
			found.push({ at: m.index, ids, plural: m[1] === 's' });
			// (taken out, so a part of this name is not found in it again)
			text = `${text.slice(0, m.index + 1)}${'_'.repeat(m[0].length - 1)}${text.slice(m.index + m[0].length)}`;
		}
	}
	/** @type {Set<string>} */
	const out = new Set(found.filter((f) => f.ids.length === 1 || f.plural).flatMap((f) => f.ids));
	const places = [...out].map((id) => / of (\w+)/.exec(names.get(id) ?? '')?.[1]).filter(Boolean);
	for (const f of found.sort((a, b) => a.at - b.at)) {
		if (f.ids.length === 1 || f.plural) continue;
		// "Enter Antipholus of Syracuse, Antipholus wearing the chain": the same one again
		if (f.ids.some((id) => out.has(id)) && !/\b(brothers|sisters|twins|both|two)\b/i.test(phrase)) continue;
		const open = f.ids.filter((id) => !out.has(id));
		const sameplace = open.filter((id) => places.some((p) => names.get(id)?.endsWith(` of ${p}`)));
		const pool = sameplace.length ? sameplace : open;
		const pick = pool.filter(likely);
		// "the brothers Antipholus": a plural word before the name takes them all
		if (/\b(brothers|sisters|twins)\b/i.test(phrase)) open.forEach((id) => out.add(id));
		else if (pick.length || pool.length) out.add((pick[0] ?? pool[0]));
	}
	return [...out];
}

/** words of a direction that name people who do not move: whose servant someone is, who cannot see them, where they come from */
const aside = (/** @type {string} */ s, /** @type {Set<string>} */ known) =>
	s
		.replace(/\b(?:unseen|unobserved|unknown)\b.*$/i, '')
		.replace(/,?\s*\b(?:wife|husband|servant|son|daughter|sister|brother|maid|man) (?:to|of) [^,;]*/gi, '')
		.replace(/\b(?:from|to) (?:the |a |an )?[^,;]*?(?=$|[,;]| with | and )/gi, '')
		// "Egeon the Merchant of Syracuse", "Angelo the goldsmith": a description, not another person
		.replace(/\b([A-Z]\w+) the [A-Za-z]+(?: of [A-Z]\w+)?(?=$|[,;.]| and | with )/g, (m, name) => (known.has(fold(name)) ? name : m));

/** the italic runs of a speech: what is done while it is said @param {string} text */
const italics = (text) => [...text.matchAll(/(?<![*\\])\*(?![*\s])([^*]+?)(?<![\s\\])\*(?!\*)/g)].map((m) => m[1].replace(/^[,;\s]+/, ''));

/** a direction's sentences ("Dr." does not end one) @param {string} s */
const sentences = (s) => s.split(/(?<!\b(?:Dr|Mr|Mrs|St))[.;!]+(?:\s+|$)/).map((x) => x.trim()).filter(Boolean);

/**
 * @param {Paragraph[]} paragraphs the text as it is read, headings and paragraphs
 * @param {Who[]} characters
 * @returns {Slide[]} one per paragraph, the cast list left out
 */
export function stageScript(paragraphs, characters) {
	const aliases = aliasesOf(characters);
	const names = new Map(characters.map((c) => [c.id, fold(c.name)]));
	const known = new Set(aliases.map((a) => a.alias));
	/** @type {Slide[]} */
	const slides = [];
	/** the headings over the paragraph, by level @type {string[]} */
	const headings = [];
	let castLevel = 0;
	/** @type {Set<string>} */
	const stage = new Set();
	/** who goes once the line is said @type {Set<string>} */
	const leaving = new Set();
	/** who is to be heard from offstage next: an id, or '*' for whoever speaks */
	let calling = '';
	/** the latest speakers, the last first @type {string[]} */
	let recent = [];
	let cleared = false;

	for (let i = 0; i < paragraphs.length; i++) {
		const p = paragraphs[i];
		const level = p.level ?? 0;
		if (level > 0) {
			const title = p.text.replace(/^#{1,6}\s*/, '').replace(/[*_]/g, '').trim();
			headings.length = level - 1;
			headings[level - 1] = title;
			if (CAST_HEADING.test(title)) castLevel = level;
			else if (castLevel && level <= castLevel) castLevel = 0;
			cleared = true;
			continue;
		}
		if (castLevel) continue;

		const before = new Set(stage);
		if (cleared) {
			stage.clear();
			leaving.clear();
			recent = [];
			calling = '';
			cleared = false;
		}
		for (const id of leaving) stage.delete(id);
		leaving.clear();

		const speaker = p.characterId && names.has(p.characterId) ? p.characterId : null;
		const line = speaker ? p.text.replace(/^\*\*[^*]+\*\*\s*/, '').replace(/^\*\s*[,;]\s*/, '*') : p.text.replace(/^\*+|\*+$/g, '');
		let offstage = false;

		/** who says nothing more before the next heading */
		const silent = () => {
			const later = new Set();
			for (let j = i + 1; j < paragraphs.length && !(paragraphs[j].level ?? 0); j++) later.add(paragraphs[j].characterId);
			return [...stage].filter((id) => !later.has(id));
		};

		/** @param {string} direction @param {boolean} inline */
		const follow = (direction, inline) => {
			const go = (/** @type {string[]} */ ids) => ids.forEach((id) => (inline ? leaving.add(id) : stage.delete(id)));
			for (const sentence of sentences(direction)) {
				const said = aside(sentence, known);
				const on = (/** @type {string} */ id) => stage.has(id);
				const except = /\ball(?: \w+)? (?:but|except)\b(.*?)\b(?:exits?|exeunt)\b|\b(?:exits?|exeunt)\b all(?: \w+)? (?:but|except)\b(.*)$|\ball (?:exit|exeunt) (?:but|except)\b(.*)$/i.exec(said);
				if (except) {
					const stay = new Set(named(except[1] ?? except[2] ?? except[3] ?? '', aliases, names, on));
					go([...stage].filter((id) => !stay.has(id)));
				} else if (REMAINS.test(said) && !EXITS.test(said)) {
					const stay = new Set(named(said.replace(REMAINS, ''), aliases, names, on));
					if (stay.size) go([...stage].filter((id) => !stay.has(id)));
				} else if (EXITS.test(said)) {
					const who = named(said, aliases, names, on);
					if (who.length) go(who);
					else if (/\b(he|she)\b/i.test(said) || /^\W*(exit|exits)\W*$/i.test(said)) go(recent.slice(0, 1));
					else if (/\b(they|both|exeunt)\b/i.test(said) && !/\ball\b/i.test(said)) {
						const done = silent();
						go(done.length ? done : recent.slice(0, 2));
					} else if (/\ball\b|^\W*exeunt\W*$/i.test(said)) go([...stage]);
					// ("Exit one to the Abbess": someone who is no character of the play)
				} else if (ENTERS.test(said)) {
					named(said, aliases, names, (id) => !stage.has(id)).forEach((id) => stage.add(id));
				}
			}
		};

		if (!speaker) {
			if (CALLS.test(line)) calling = named(line, aliases, names, () => true)[0] ?? '*';
			else follow(line, false);
		} else {
			const directions = italics(line);
			// (only a direction the speech opens with: "a cry within", further on, is a noise and not the speaker)
			offstage = (/^\*[^*]/.test(line) && OFFSTAGE.test(directions[0] ?? '')) || calling === '*' || calling === speaker;
			calling = '';
			if (!offstage) stage.add(speaker);
			else stage.delete(speaker);
			recent = [speaker, ...recent.filter((id) => id !== speaker)];
			for (const d of directions) follow(d, true);
		}

		const onstage = [...stage];
		slides.push({
			id: p.id,
			scene: headings.filter(Boolean).join(' · '),
			speaker,
			line,
			offstage,
			onstage,
			enter: onstage.filter((id) => !before.has(id)),
			exit: [...before].filter((id) => !stage.has(id))
		});
	}
	return slides;
}

/**
 * The initials on each character's chit: the first letters of the name's main words ("Dromio of Syracuse" is DS), or, for a
 * one-word name whose first letter another shares, as many of its first letters as tell it apart (and at least two).
 * @param {Who[]} characters
 * @returns {Map<string, string>} by character id
 */
export function initialsOf(characters) {
	const words = (/** @type {string} */ name) => name.split(/[\s,.-]+/).filter((w) => w && !SMALL.has(w.toLowerCase()));
	const short = characters.map((c) => ({ id: c.id, words: words(c.name), initials: words(c.name).slice(0, 3).map((w) => w[0].toUpperCase()).join('') }));
	return new Map(
		short.map((s) => {
			const others = short.filter((o) => o.id !== s.id);
			if (s.words.length !== 1 || !others.some((o) => o.initials === s.initials)) return [s.id, s.initials || '?'];
			const word = s.words[0];
			let n = 2;
			while (n < Math.min(4, word.length) && others.some((o) => o.words[0]?.startsWith(word.slice(0, n)))) n++;
			return [s.id, word.slice(0, n)];
		})
	);
}
