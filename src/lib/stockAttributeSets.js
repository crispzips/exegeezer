/**
 * The stock attribute sets: the attributes of tabletop games whose text is openly licensed, written out flat (a skill
 * is a yes/no for being proficient, its governing ability named in the description). Only the names of the game's
 * attributes are taken, with short descriptions in our own words; the credit lines are those the licences ask for.
 * `scripts/seed-attribute-sets.mjs` stores them under The Exegeezer, once each.
 *
 * @typedef {{ name: string, kind: 'fixed' | 'variable' | 'binary' | 'text', description?: string, minimum?: number, maximum?: number }} StockAttribute
 * @type {{ name: string, description: string, source: string, licence: string, credit: string, attributes: StockAttribute[] }[]}
 */

/** @param {string[]} names @param {number} minimum @param {number} maximum @param {string} [description] */
const numbers = (names, minimum, maximum, description) => names.map((name) => ({ name, kind: /** @type {const} */ ('fixed'), minimum, maximum, description }));
/** @param {string[]} names @param {string} [description] */
const texts = (names, description) => names.map((name) => ({ name, kind: /** @type {const} */ ('text'), description }));

const ABILITIES = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'];

const SKILLS_5E = [
	['Acrobatics', 'Dexterity'], ['Animal Handling', 'Wisdom'], ['Arcana', 'Intelligence'], ['Athletics', 'Strength'],
	['Deception', 'Charisma'], ['History', 'Intelligence'], ['Insight', 'Wisdom'], ['Intimidation', 'Charisma'],
	['Investigation', 'Intelligence'], ['Medicine', 'Wisdom'], ['Nature', 'Intelligence'], ['Perception', 'Wisdom'],
	['Performance', 'Charisma'], ['Persuasion', 'Charisma'], ['Religion', 'Intelligence'], ['Sleight of Hand', 'Dexterity'],
	['Stealth', 'Dexterity'], ['Survival', 'Wisdom']
];

const FATE_SKILLS = ['Athletics', 'Burglary', 'Contacts', 'Crafts', 'Deceive', 'Drive', 'Empathy', 'Fight', 'Investigate', 'Lore', 'Notice', 'Physique', 'Provoke', 'Rapport', 'Resources', 'Shoot', 'Stealth', 'Will'];
const FATE_CREDIT =
	'This work is based on Fate Core System and Fate Accelerated Edition (found at http://www.faterpg.com/), products of Evil Hat Productions, LLC, developed, authored, and edited by Leonard Balsera, Brian Engard, Jeremy Keller, Ryan Macklin, Mike Olson, Clark Valentine, Amanda Valentine, Fred Hicks, and Rob Donoghue, and licensed for our use under the Creative Commons Attribution 3.0 Unported license (http://creativecommons.org/licenses/by/3.0/).';

const BLADES_ACTIONS = [
	['Hunt', 'Insight'], ['Study', 'Insight'], ['Survey', 'Insight'], ['Tinker', 'Insight'],
	['Finesse', 'Prowess'], ['Prowl', 'Prowess'], ['Skirmish', 'Prowess'], ['Wreck', 'Prowess'],
	['Attune', 'Resolve'], ['Command', 'Resolve'], ['Consort', 'Resolve'], ['Sway', 'Resolve']
];

export const STOCK_SETS = [
	{
		name: 'D&D 5e (SRD 5.1)',
		description: 'The six abilities, the proficiency and combat basics, and proficiency in each saving throw and skill, from the 5th-edition System Reference Document.',
		source: 'https://dnd.wizards.com/resources/systems-reference-document',
		licence: 'CC BY 4.0',
		credit:
			'This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.',
		attributes: [
			...numbers(ABILITIES, 1, 30, 'An ability score.'),
			{ name: 'Level', kind: 'fixed', minimum: 1, maximum: 20 },
			{ name: 'Proficiency bonus', kind: 'fixed', minimum: 2, maximum: 6 },
			{ name: 'Armor Class', kind: 'fixed', minimum: 0 },
			{ name: 'Speed', kind: 'fixed', minimum: 0, description: 'In feet.' },
			{ name: 'Hit points', kind: 'variable', minimum: 0, description: 'Current, out of the maximum.' },
			{ name: 'Inspiration', kind: 'binary' },
			...ABILITIES.map((a) => ({ name: `${a} saving throw`, kind: /** @type {const} */ ('binary'), description: 'Proficient in this saving throw.' })),
			...SKILLS_5E.map(([name, ability]) => ({ name, kind: /** @type {const} */ ('binary'), description: `Proficient in this skill (uses ${ability}).` }))
		]
	},
	{
		name: 'Fate Accelerated',
		description: 'Six approaches, aspects, stunts, stress and consequences, from Fate Accelerated Edition.',
		source: 'https://fate-srd.com/fate-accelerated',
		licence: 'CC BY 3.0',
		credit: FATE_CREDIT,
		attributes: [
			...['Careful', 'Clever', 'Flashy', 'Forceful', 'Quick', 'Sneaky'].map((name) => ({ name, kind: /** @type {const} */ ('fixed'), minimum: 0, description: 'An approach, rated on the Fate ladder (0 is Mediocre, 1 Average, 2 Fair, 3 Good).' })),
			...texts(['High concept', 'Trouble', 'Aspect', 'Another aspect', 'Stunts']),
			{ name: 'Refresh', kind: 'fixed', minimum: 1 },
			{ name: 'Fate points', kind: 'variable', minimum: 0 },
			{ name: 'Stress', kind: 'variable', minimum: 0, description: 'Boxes ticked, out of the number the character has.' },
			...texts(['Mild consequence', 'Moderate consequence', 'Severe consequence'])
		]
	},
	{
		name: 'Fate Core',
		description: 'The eighteen skills, aspects, stunts, stress and consequences, from Fate Core.',
		source: 'https://fate-srd.com/fate-core',
		licence: 'CC BY 3.0',
		credit: FATE_CREDIT,
		attributes: [
			...numbers(FATE_SKILLS, 0, 8, 'A skill, rated on the Fate ladder (+1 Average to +8 Legendary).'),
			...texts(['High concept', 'Trouble', 'Aspect', 'Another aspect', 'Third aspect', 'Stunts']),
			{ name: 'Refresh', kind: 'fixed', minimum: 1 },
			{ name: 'Fate points', kind: 'variable', minimum: 0 },
			{ name: 'Physical stress', kind: 'variable', minimum: 0 },
			{ name: 'Mental stress', kind: 'variable', minimum: 0 },
			...texts(['Mild consequence', 'Moderate consequence', 'Severe consequence'])
		]
	},
	{
		name: 'Blades in the Dark',
		description: 'Twelve actions and the three attributes they feed, with stress, trauma and harm, from the Blades in the Dark SRD. The three attributes are entered, not worked out.',
		source: 'https://bladesinthedark.com/',
		licence: 'CC BY 3.0',
		credit:
			'This work is based on Blades in the Dark (found at http://www.bladesinthedark.com/), product of One Seven Design, developed and authored by John Harper, and licensed for our use under the Creative Commons Attribution 3.0 Unported license (http://creativecommons.org/licenses/by/3.0/).',
		attributes: [
			...BLADES_ACTIONS.map(([name, attribute]) => ({ name, kind: /** @type {const} */ ('fixed'), minimum: 0, maximum: 4, description: `An action (dots), under ${attribute}.` })),
			...['Insight', 'Prowess', 'Resolve'].map((name) => ({ name, kind: /** @type {const} */ ('fixed'), minimum: 0, maximum: 4, description: 'An attribute: how many of its actions have at least one dot.' })),
			...texts(['Playbook', 'Heritage', 'Background', 'Vice']),
			{ name: 'Stress', kind: 'variable', minimum: 0, maximum: 9 },
			...texts(['Trauma', 'Harm']),
			{ name: 'Armor', kind: 'binary' },
			{ name: 'Heavy armor', kind: 'binary' },
			{ name: 'Special armor', kind: 'binary' }
		]
	},
	{
		name: 'Knave',
		description: 'Six ability bonuses, hit points, level and armour, from Knave 1.0.',
		source: 'https://questingbeast.itch.io/knave',
		licence: 'CC BY 4.0',
		credit: 'Knave, by Ben Milton (Questing Beast), is licensed under the Creative Commons Attribution 4.0 International License (https://creativecommons.org/licenses/by/4.0/).',
		attributes: [
			...numbers(ABILITIES, 0, 10, 'An ability bonus.'),
			{ name: 'Level', kind: 'fixed', minimum: 1, maximum: 10 },
			{ name: 'Hit points', kind: 'variable', minimum: 0 },
			{ name: 'Armour', kind: 'fixed', minimum: 0 },
			{ name: 'Item slots', kind: 'fixed', minimum: 0 },
			{ name: 'Experience', kind: 'fixed', minimum: 0 },
			...texts(['Spells and special abilities'])
		]
	},
	{
		name: 'Cairn',
		description: 'Strength, Dexterity and Will, hit protection, armor, fatigue and background, from Cairn.',
		source: 'https://github.com/yochaigal/cairn',
		licence: 'CC BY-SA 4.0',
		credit: 'Cairn, by Yochai Gal (https://cairnrpg.com/), is licensed under the Creative Commons Attribution-ShareAlike 4.0 International License (https://creativecommons.org/licenses/by-sa/4.0/). Anything made from it carries the same licence.',
		attributes: [
			...numbers(['Strength', 'Dexterity', 'Will'], 0, 18),
			{ name: 'Hit protection', kind: 'variable', minimum: 0 },
			{ name: 'Armor', kind: 'fixed', minimum: 0, maximum: 3 },
			{ name: 'Fatigue', kind: 'fixed', minimum: 0 },
			{ name: 'Deprived', kind: 'binary' },
			{ name: 'Gold', kind: 'fixed', minimum: 0 },
			...texts(['Background', 'Traits', 'Scars'])
		]
	}
];
