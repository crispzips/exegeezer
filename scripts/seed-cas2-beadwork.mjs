// Dev-only: a hexadic game map (a beadwork) adapted from Cairn's CAS-2, "Rise of the Blood Olms" by Yochai Gal
// (CC BY-SA 4.0, https://cairnrpg.com/adventures/first-party/cas-2/), for Claude's test account:
//   - the twelve caves are tiles, set so that every passage between two caves is a linkage across a shared side
//     (the passages are read off the adventure's map; touching sides with no linkage are walls);
//   - its characters, creatures, relic, tools and background are tiles too, but in clusters of their own (what is known
//     above the caves, people and creatures to the right, objects below left), each one empty place from the gameboard and
//     from each other: touching sides on a map mean walls and passages, so context tiles mustn't touch the gameboard;
//   - some tiles are locked (see src/lib/locks.js) behind the tiles that explain them, so that the map plays as a mystery.
//   node scripts/seed-cas2-beadwork.mjs
// Run scripts/migrate-locks.sql and scripts/seed-test-user.mjs first (the account's email is in .env.test-user). The words
// are the adventure's own, adapted and condensed; the text carries the adventure's imported details, and so its licence.
// Safe to re-run: every row has a fixed id, and a beadwork that is there already is left alone. Refuses to touch any
// database that isn't on localhost.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import postgres from 'postgres';
import { adjacent, isPlace, placeKey } from '../src/lib/tiling.js';
import { isLock, wouldLoop } from '../src/lib/locks.js';
import { isRegionColor } from '../src/lib/regions.js';

dotenv.config();
const { DATABASE_URL } = process.env;
const host = new URL(DATABASE_URL ?? 'x://').hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error(`Refusing: database host "${host}" is not local`);

const TEST_EMAIL = /^TEST_USER_EMAIL=(.+)$/m.exec(readFileSync(new URL('../.env.test-user', import.meta.url), 'utf8'))?.[1]?.trim();
if (!TEST_EMAIL) throw new Error('.env.test-user has no TEST_USER_EMAIL');

/** the same id for the same key on every run */
const idFor = (key) => {
	const h = createHash('sha256').update(`exegeezer-seed-cas2:${key}`).digest('hex');
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const TESSELLATION = 'hexadic';
const TITLE = 'Rise of the Blood Olms: a hexadic map';
const DESCRIPTION =
	'The caves of Cairn’s CAS-2 as a map of hexagons: each passage a linkage, and the story’s people, creatures, tools and secrets tiles in clusters near the caves, some locked until you have read what explains them.';
const DETAILS = [
	{
		source: 'Cairn',
		sourceUrl: 'https://cairnrpg.com/adventures/first-party/cas-2/',
		title: 'CAS-2: Rise of the Blood Olms',
		author: 'Words by Yochai Gal, Editing by Derek B., Cover & Map art by Ari-Matti Toivonen, Layout & Rusal Art by Adam Hensley',
		publisher: 'Cairn Press',
		license: 'CC BY-SA 4.0',
		rights:
			'Licensed CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/): reuse must credit the authors and share alike. Source files: https://github.com/yochaigal/cairn/blob/main/adventures/first-party/cas-2.md',
		language: 'English',
		identifier: 'adventures/first-party/cas-2.md'
	}
];

// ---------------------------------------------------------------------------
// The tiles. `lock` is 'open' (the default), 'visible' or 'hidden'; `needs` lists the keys of the tiles to be visited first.
// The first tile is in the middle.
// ---------------------------------------------------------------------------

/** @type {{ key: string, q: number, r: number, title: string, body: string, description?: string, lock?: string, needs?: string[], region: string }[]} */
// The gameboard (the caves) fills q -2..1, r -2..0. Each context cluster stands one empty place clear of it.
const TILES = [
	// --- the caves -----------------------------------------------------------------------------------------------
	{
		key: 'c5', q: 0, r: 0, region: 'caves', title: 'C5. Ladder Room',
		description: 'A muddy room under the camp.',
		body:
			'A **rope ladder** dangles from a hole in the ceiling. In the Southwest corner is an **iron box**. Dead fish stick out from the muddy **ground**, which slopes up to higher ground from the East exit.\n\n' +
			'- **Rope**: the ladder and its tunnel to the outside are both 12 ft long. Like the rest of the room, the tunnel is very muddy and looks newly made.\n' +
			'- **Iron box**: two pitons and dried rations (2 uses left).\n' +
			'- **Ground**: white, guano-flecked shoe prints cross the room.'
	},
	{
		key: 'c1', q: 1, r: 0, region: 'caves', title: 'C1. Campsite',
		description: 'Where the party arrives. The air smells of rotting flesh.',
		body:
			'The **air** smells strongly of rotting flesh. Two wooden **crates** sit next to a burnt-out **campfire**, and a small **tunnel** is dug into the earth close by. Four **blankets** lie at the East end of camp.\n\n' +
			'- **Air**: the box of Red Hermit Fruit is the source of the smell.\n' +
			'- **Crates**: the lids are in a neat pile nearby. One box holds 1d6 small digging tools that are just beginning to rust, and a single pickaxe (d6) at the bottom that is still in good condition. The other is packed with Red Hermit Fruit, but all but one have rotted away.\n' +
			'- **Tunnel**: a rope ladder hangs from pitons nearby. It leads down 12 ft to the Ladder Room.\n' +
			'- **Blankets**: extremely wet and moldy. One is slightly smaller than the others: it belongs to Jhel-Fries. Beneath them the ground is littered with shoe prints heading East to the cave entrance.'
	},
	{
		key: 'c2', q: 1, r: -1, region: 'caves', title: 'C2. Cave Entrance',
		description: 'A blue-ringed cave mouth, once under water.',
		body:
			'Blue **moss** grows on the lip of a large vertical **cave mouth**. Dead **river vegetation** and stones are strewn about. The **ground** in front of the entrance is ringed with mud.\n\n' +
			'- **Moss**: just ordinary blue moss. A handful is worth about 10gp in the Cities.\n' +
			'- **Cave**: the hiss of exposed methane from the Tube Worm Hive is faintly audible, but only in perfect silence.\n' +
			'- **Vegetation**: dead plants, shells, flat stones and water lines show this area was once under water.\n' +
			'- **Ground**: muddy shoe prints to the West lead uphill to the Campsite.\n' +
			'- **Entrance**: an exposed fire begins to flicker blue near the Hive.'
	},
	{
		key: 'c3', q: 1, r: -2, region: 'caves', title: 'C3. Tube Worm Hive',
		description: 'A tinderbox of gas and carcasses.',
		body:
			'The **air** in the room is suffocating. Three fat **worm carcasses** litter the ground. Egg-like **sacks** are piled in the Northeast corner. A large **vent** in the **floor** on the South wall hisses noisily.\n\n' +
			'- **Air**: gas from the decaying worms and the methane vents has made this room a tinderbox. Entering with an exposed flame causes an explosion: d6 STR damage to anyone nearby, and the source of the flame is destroyed.\n' +
			'- **Carcasses**: they show obvious bite damage.\n' +
			'- **Sacks**: a clutch of d6 eggs. Placed in water, they hatch within a few days.\n' +
			'- **Vent**: extremely hot. Covering it makes the air breathable after 1d4 hours.\n' +
			'- **Floor**: level, but it slopes upward past the West and North exits. The gas rises toward the Ambush Room.'
	},
	{
		key: 'c4', q: 0, r: -1, region: 'caves', title: 'C4. Ambush Room',
		description: 'A tight corridor, and someone waiting above it.',
		body:
			'A tight corridor with high ceilings and sandy **ground**. At the East end a narrow passage is formed between two large **rocks**. In the ceiling are many **stalactites** and **ledges**. The **air** is heavy and uncomfortable. The East exit slopes downward toward the Tube Worm Hive.\n\n' +
			'- **Ground**: parallel lines show that the rocks were dragged into their position.\n' +
			'- **Rocks**: shoved into place, narrowing the walking space. The first person to step between them is struck by a stalactite dropped by High Lector Geteli from the ledge above (d8 STR damage).\n' +
			'- **Stalactite**: half broken, as if smashed. It hangs close to the wide ledge.\n' +
			'- **Ledges**: two on the North wall, one on the South. The South ledge is near the ceiling and needs time and effort to climb, or the proper tools. The North ledges are easier to clamber onto, and the topmost gives clear sight of the South ledge. Shining a light on the lowest shelf reveals human footprints.\n' +
			'- **Air**: gas from the Hive drifts in, and lit flames flicker blue.'
	},
	{
		key: 'c6', q: -1, r: 0, region: 'caves', title: 'C6. Bat Room',
		description: 'Bats fled here. A fungus hides a crawlway.',
		body:
			'The room smells awful, and the **floor** is a mess. High-pitched **noises** chirp from above, where long stalactites protrude from the ceiling. A large white **fungus** grows on the West wall.\n\n' +
			'- **Floor**: guano and rotten Hermit Tree fruit. Webbed footprints are visible in the white gunk, but they are impossible to follow.\n' +
			'- **Noises**: hundreds of bats nest in the ceiling after fleeing here from the Atrium.\n' +
			'- **Fungus**: grows in thick ropes that can be pushed aside. Toxic only if eaten. It hides a tunnel into the Well, just large enough to crawl through, single file.'
	},
	{
		key: 'c7', q: -1, r: -1, region: 'caves', title: 'C7. Atrium',
		description: 'An enormous tree hangs from the ceiling, dying.',
		body:
			'An enormous **tree** hangs from the ceiling, its roots exposed. A small volume of **water** is pooled below. Near the South **wall**, two **corpses** lie face-down.\n\n' +
			'- **Tree**: a Red Hermit Tree, dying from lack of water. If water is restored and the roots are fully immersed, it will survive and bear fruit again, and so will the Olms of the Olm Den. Its upper branches are spackled in guano: it is usually covered in bats, but they fled to the Bat Room when it stopped bearing fruit.\n' +
			'- **Water**: a small pool carved into the ground at a slope, enough to replenish the party’s supplies and no more. Rotten fruit floats on top. The water can be restored by destroying the dam in the Blood Olm Lair.\n' +
			'- **Corpses**: Faraj and Oren, dismembered by a Blood Olm, dead for at least three days.'
	},
	{
		key: 'c8', q: 0, r: -2, region: 'caves', title: 'C8. Olm Den',
		description: 'Warm, cramped, humid; a healthy spring behind a mud wall.',
		body:
			'Warm and cramped. 10-14 **Olms** sleep, eat and whisper. The **walls** are packed mud painted with bursts of color. A small **divider** on the Northeast side is filled with water. The room is very humid and warm. Rotting fruit and excrement litter the floor.\n\n' +
			'- **Olms**: sickly, of many sizes. Some are unmoving. They ignore the party unless it carries fresh fruit, which they can smell. They cannot speak, but show signs of high intelligence.\n' +
			'- **Walls**: swirls of color of packed guano and fruit tell a story. The Olms (painted with eyes) came down the river from the mountains and made a home in the caves. They found the fruit tree, and there was much rejoicing. An Olm eats the flesh of a tube worm, and is chased away by its former clan.\n' +
			'- **Divider**: clear water bubbles up from a spring, surrounded by a waist-high mud wall. The spring is still very healthy: fish swim, vegetation grows, and methane vents release periodic warm gas. The water is safe to drink. If the mud wall is destroyed, the spring floods the Olm Den, the Tube Worm Hive and the Cave Entrance, partly restoring life to the caverns. Without water for the tree in the Atrium these Olms will still perish.'
	},
	{
		key: 'c10a', q: -1, r: -2, region: 'caves', title: 'C10a. Blockade',
		description: 'A wall of mud, and shoe prints that walk into it.',
		body:
			'The corridor to this room is blocked by a wall of **mud** from floor to ceiling. White **shoe prints** lead into the corridor.\n\n' +
			'- **Mud**: perfectly smooth, packed and dried. It can be cut through by hand in an hour, or in a few minutes with digging tools. (A relic that shapes mud as if it were water would do it at once, but the one who holds it is on the other side.)\n' +
			'- **Shoe prints**: white from guano. They lead directly into the wall, as if it weren’t there.\n' +
			'- Speaking loudly here attracts the occupant of the Refuge, who calls out. Because of the mud, her voice is heavily muffled.'
	},
	{
		key: 'c10b', q: -2, r: -2, region: 'caves', title: 'C10b. Refuge', lock: 'visible', needs: ['tools'],
		description: 'Circular, with perfectly smooth walls.',
		body:
			'Circular, with perfectly smooth walls. A young, mud-spackled **woman** crouches on the floor, pointing a spade toward the entry.\n\n' +
			'She is Jhel-Fries, hiding from both the Blood Olms and High Lector Geteli. If the party is amenable, she tells them her comrades were beset by a terrible creature that first quenched their torches, then attacked. She and Geteli hid among the Olms in the Olm Den, but when Geteli turned on her she took the Mud Sieve and used it to hide behind the blockade. If asked about the Tube Worms in the Hive, she admits that Geteli did partake of their flesh.'
	},
	{
		key: 'c9', q: -2, r: -1, region: 'caves', title: 'C9. Blood Olm Lair',
		description: 'Freshly carved mud walls, wet with condensation, and carnage.',
		body:
			'Freshly carved mud **walls**, wet with condensation. Corpses and **carnage** are strewn about. There are three **Blood Olms** here.\n\n' +
			'- **Walls**: they look recently formed. Water drips through a dam on the North side. The expedition used the Mud Sieve here to block off an underground river, killing the tree’s water supply. If the dam is damaged it bursts in 1d4 minutes and fills the cavern (DEX save to swim to safety).\n' +
			'- **Carnage**: the remains of a half-dozen Olms, Tube Worms and bats.\n' +
			'- **Blood Olms**: at most three, depending on how the party moved through the caves. If they came in by the Campsite or made much noise, the Blood Olms are awake and on guard: roll on the reaction table. If they came in by the Cave Entrance and went through the caves with care, the creatures are asleep. The Blood Olms will not let anyone flood their lair, and attack anyone who tries to break the dam.'
	},
	{
		key: 'c11', q: -2, r: 0, region: 'caves', title: 'C11. Well',
		description: 'The bottom of a dry well, where an old spirit lives.',
		body:
			'A small, circular room with **walls** of stone and a great hole instead of a ceiling. A pile of **refuse** (bones, glass and metal) is pushed into the West side. On the East side a large bolt of canvas is draped over a stone **slab**. Unless the bats have left the Bat Room, Rusal is here.\n\n' +
			'- **Walls**: the very bottom of a dry well. The hole above continues for 80 ft before it reaches a muddy ceiling, the result of the well’s collapse decades ago.\n' +
			'- **Refuse**: an ancient metal pail, small porcelain cups, and a human skeleton. The cups are in excellent condition but very fragile, worth 150gp as a set. Rusal says he found the skeleton many years ago and kept it because he was lonely. He attacks anyone who touches it.\n' +
			'- **Slab**: Rusal sleeps on the canvas. The slab was once part of the old village, long destroyed, that used this well.'
	},

	// --- people and creatures (a cluster of six) -------------------------------------------------------------------
	{
		key: 'geteli', q: 4, r: 0, region: 'people', title: 'High Lector Geteli', lock: 'hidden', needs: ['c4'],
		description: 'Antagonist. A Scrivener turned insane.',
		body:
			'6 HP, 11 STR, 15 DEX, 17 WIL, sharpened piton (d6). A lanky, haughty Scrivener turned insane.\n\n' +
			'- A few days after damming the river, he ate the flesh of a Tube Worm. It slowly drove him mad, and his eyes went a deep crimson. He tried to murder Jhel-Fries, and failed.\n' +
			'- He carries a small scroll (petty) explaining how the Mud Sieve works. Three black marks at the bottom of the page show how many charges the relic has when recharged.\n' +
			'- He can only be cured by specialized healing in the Cities. He resists any attempt to leave the caves, and tries to kill any living creature he meets.'
	},
	{
		key: 'jhel', q: 5, r: 0, region: 'people', title: 'Jhel-Fries', lock: 'hidden', needs: ['c10b'],
		description: 'Ally. A local caver, fifteen years old.',
		body:
			'2 HP, 8 STR, 14 DEX, 11 WIL, spade (d6). A local hired for her caving experience, with experience in cave diving. She is 15 years old.\n\n' +
			'She is the last of the expedition team who is alive besides Geteli, and she currently holds the Mud Sieve. Her comrades Faraj and Oren are dead.'
	},
	{
		key: 'rusal', q: 3, r: 0, region: 'people', title: 'Rusal', lock: 'hidden', needs: ['c11'],
		description: 'A spirit of the river and the cave.',
		body:
			'A green-skinned, elderly humanoid with a long white beard that touches his toes. His frog-like eyes are clouded but quick. His hands and feet are webbed, and he is always nude.\n\n' +
			'- A spirit of the river and cave, Rusal has always lived in these caves. He moved into the old well only after the bats took over his home in the Bat Room. He is deeply concerned with imbalance in nature, but will not act against the Blood Olms: “They’re part of the new balance, now.”\n' +
			'- He is very unhappy: the river lost most of its water, the interlopers moved the mud around as if it were water, the tree began to die, and the Olms turned cannibalistic. If the bats are allowed to return to the Atrium he is most grateful and bestows a **boon** on one PC.\n' +
			'- Otherwise he gladly trades, offering great power for a price. He takes payment only in obscure, abstract concepts: a person’s speech, their memories of home, their ambitions, their laughter. He loves deals of any kind, especially deals within deals.\n' +
			'- He cannot be harmed by any normal means, but flees from burning tobacco or incense (he just dislikes the smell). He likes music and dancing.\n\n' +
			'**Boons** (d6; reroll a duplicate or an inapplicable result):\n' +
			'1. Water-breathing. The longer you spend in the water, the more you need to return.\n' +
			'2. Cure a disease or ailment. Reroll STR or DEX and keep the result.\n' +
			'3. A great talent, worthy of a great artist. It gives you no pleasure.\n' +
			'4. Permanently sear a spellbook into your mind (lose 1d4 WIL). This destroys the spellbook.\n' +
			'5. A key to any door that works only once. It looks like a fishbone (petty).\n' +
			'6. The truth behind one powerful secret. Only you hear the results.'
	},
	{
		key: 'olm', q: 4, r: 1, region: 'people', title: 'Blood Olm', lock: 'hidden', needs: ['c9'],
		description: 'Blind, carnivorous, openly cannibalistic.',
		body:
			'8 HP, 14 STR, 11 DEX, 4 WIL, claws (d8+d8).\n\n' +
			'- Blind, carnivorous humanoids that hunt by heat signature. Openly cannibalistic.\n' +
			'- They avoid areas with methane gas, and try to quench any open flame.\n' +
			'- **Critical damage**: a large chunk of flesh is bitten off (d6 STR damage).'
	},
	{
		key: 'olms', q: 4, r: -1, region: 'people', title: 'Olms', lock: 'visible', needs: ['c8'],
		description: 'Peaceful, blind cave dwellers. Dying.',
		body:
			'2 HP, 8 STR, 6 DEX, 12 WIL, claws (d8+d8). Vegetarian. They only fight in self-defense.\n\n' +
			'Peaceful, blind cave dwellers. They breathe air, but can swim and hold their breath for long periods. They have excellent hearing and can detect the faintest vibrations or changes in temperature. They live off Red Hermit Tree fruit and river plants.\n\n' +
			'After the expedition closed off the water in the Atrium, the tree stopped bearing fruit. Without it the Olms are dying. Some have turned to eating tube worms and gone mad, becoming Blood Olms.'
	},
	{
		key: 'worms', q: 5, r: -1, region: 'people', title: 'Tube Worms', lock: 'visible', needs: ['c3'],
		description: 'Dog-sized, blind, with antler-like tubes.',
		body:
			'Dog-sized herbivores with short, stubby legs. They are blind, and have antler-like tubes on their heads. All of the adults in the cave are already dead.\n\n' +
			'Some Olms ate tube worm flesh, and it woke a carnivorous impulse deep within them. High Lector Geteli ate it too.'
	},

	// --- objects (a cluster of three) --------------------------------------------------------------------------------
	{
		key: 'tools', q: -5, r: 2, region: 'objects', title: 'Digging tools',
		description: 'Small digging tools, rusting, and a good pickaxe.',
		body:
			'In a crate at the Campsite: 1d6 small digging tools that are just beginning to rust, and at the bottom a single **pickaxe** (d6) in good condition.\n\n' +
			'With them a wall of packed mud can be cut through in a few minutes, not an hour.'
	},
	{
		key: 'sieve', q: -4, r: 2, region: 'objects', title: 'Mud Sieve', lock: 'visible', needs: ['c10b'],
		description: 'A relic that shapes mud as if it were water.',
		body:
			'A crescent-shaped stone that fits in the palm of the hand. It lets the bearer shape and separate mud as if it were water. 3 charges.\n\n' +
			'**Recharge**: leave it in a raging river for a night and a day, then recover it.\n\n' +
			'The Order of Nine will pay 1000gp (total) for its safe return. Jhel-Fries holds it now.'
	},
	{
		key: 'fallen', q: -5, r: 3, region: 'objects', title: 'What Faraj and Oren carried', lock: 'hidden', needs: ['c7'],
		description: 'The belongings of two of the dead.',
		body:
			'The larger corpse, **Oren** (a Prowler and bodyguard), carries a small knife (d6), a torch (1 use left) and 47gp.\n\n' +
			'The smaller, **Faraj** (a Scrivener and expert in Relics, a member of the Order), carries a compass (55gp) and a blunt shovel (d6).'
	},

	// --- what is known (a cluster of five) -----------------------------------------------------------------------------
	{
		key: 'order', q: -1, r: -5, region: 'story', title: 'The Order of Nine',
		description: 'Who hired you, and for what.',
		body:
			'A consortium of merchants, scholars and the very powerful, who rely on their wealth and a vast network of spies. Their focus is the discovery, identification and regulation of **Gates**. They believe **Relics** are deeply tied to the **Roots**, and pay handsomely for information about either.\n\n' +
			'Three weeks ago they sent a team of scholars led by **High Lector Geteli** to investigate a newly discovered cave system along the Silversilk River. It has not been heard from since. The Order offers **1000gp** (total) for the safe return of the **Mud Sieve**, a valuable item the survey team took, and another 100gp for the safe recovery of any of the expedition’s four members.\n\n' +
			'You travel along the river and arrive just West of the campsite.'
	},
	{
		key: 'team', q: -3, r: -5, region: 'story', title: 'The Expedition Team',
		description: 'Four people went in.',
		body:
			'- **High Lector Geteli**: a Scrivener. Haughty on the best of days. Alive.\n' +
			'- **Jhel-Fries**: a local, hired for her caving experience. Alive.\n' +
			'- **Faraj**: a Scrivener and expert in Relics, a member of the Order. Dead.\n' +
			'- **Oren**: a Prowler and bodyguard. Dead.'
	},
	{
		key: 'river', q: -2, r: -4, region: 'story', title: 'The Roots and the Silversilk River',
		description: 'The world beneath, and the river above.',
		body:
			'**The Roots**: remnants of the Old World, its labyrinthine hollows stretching for immeasurable distances underground, connecting the sewers of the cities to the far-flung ruins. Entrances to the Roots, called **Gates**, can be found throughout the realm, but are protected or shrewdly hidden.\n\n' +
			'**The Silversilk River**: a primary water source for the Cities, flowing through a tight canyon called the Fingers. In recent months the ancient river has lost much of its water, revealing a large, blue-ringed cave.'
	},
	{
		key: 'tree', q: -2, r: -6, region: 'story', title: 'The Red Hermit Tree', lock: 'visible', needs: ['c7'],
		description: 'It grows upside down, and its fruit heals.',
		body:
			'It grows upside down, hanging from the ceiling of half-submerged caves, and needs water and methane to survive. Its gourd-like fruit is sweet at first, but after a day turns brown and smells of carrion. The fruit is a delicacy, and eaten fresh it closes wounds and revitalizes the blood (recovers 1 STR and removes deprivation, once per day).\n\n' +
			'The tree in the Blue Mouth Caves is dying for lack of water: a result of the temporary dam built in the Blood Olm Lair.'
	},
	{
		key: 'truth', q: -2, r: -5, region: 'story', title: 'What’s Really Going On', lock: 'visible', needs: ['c3', 'c7', 'c9'],
		description: 'The answer to the mystery.',
		body:
			'A few days after arriving, the expedition discovered the **Red Hermit Tree** and the miraculous healing of its fruit. To harvest it more easily they dammed the river, using the Mud Sieve, in the Blood Olm Lair. Once the fruit was harvested the bats fled their tree home for the Bat Room, and the Olms became very hungry. Some took to eating Tube Worm flesh, which woke a carnivorous impulse deep within, and became Blood Olms.\n\n' +
			'Meanwhile **High Lector Geteli**, who ate the Tube Worm flesh too, has gone mad. The local caver **Jhel-Fries** is holed up in the Refuge behind the blockade, with the Sieve.\n\n' +
			'To save the caves: break the dam (the Blood Olms will fight to stop you) so that water returns to the tree and the Olms.'
	}
];

const REGIONS = {
	caves: { title: 'The caves', color: 'orange', description: 'The twelve keyed caves of the Blue Mouth Caves.' },
	people: { title: 'People and creatures', color: 'red', description: 'Allies, antagonists and the cave’s other inhabitants.' },
	objects: { title: 'Objects', color: 'cyan', description: 'Things worth finding.' },
	story: { title: 'What is known', color: 'violet', description: 'Background, and the answer.' }
};

// passages: the two sides of each are neighbors, and a linkage opens it
/** @type {{ a: string, b: string, title: string, description: string }[]} */
const PASSAGES = [
	{ a: 'c1', b: 'c2', title: 'Muddy shoe prints', description: 'Shoe prints head East, downhill, to the cave entrance, not at once visible from the camp.' },
	{ a: 'c1', b: 'c5', title: 'Rope ladder', description: 'A 12 ft muddy tunnel, a rope ladder fixed to pitons.' },
	{ a: 'c2', b: 'c3', title: 'The cave', description: 'The hiss of methane is faintly audible. Exposed flame flickers blue.' },
	{ a: 'c3', b: 'c4', title: 'The sloping corridor', description: 'Gas rises along it toward the Ambush Room.' },
	{ a: 'c4', b: 'c5', title: 'The long corridor', description: 'A tight corridor of sandy ground.' },
	{ a: 'c3', b: 'c8', title: 'The North passage', description: 'It climbs from the Hive toward the Olm Den.' },
	{ a: 'c8', b: 'c10a', title: 'The corridor North', description: 'It runs from the Den to the mud blockade.' },
	{ a: 'c10a', b: 'c10b', title: 'Through the mud', description: 'The mud must be cut through: an hour by hand, minutes with digging tools.' },
	{ a: 'c10a', b: 'c7', title: 'The top corridor', description: 'It runs West from the blockade to the Atrium.' },
	{ a: 'c7', b: 'c9', title: 'The dam corridor', description: 'It leads North to the Blood Olm Lair. Water drips through the dam.' },
	{ a: 'c7', b: 'c6', title: 'The corridor West', description: 'The bats fled along it.' },
	{ a: 'c5', b: 'c6', title: 'The West corridor', description: 'It climbs North from the Ladder Room.' },
	{ a: 'c6', b: 'c11', title: 'Behind the fungus', description: 'A tunnel just large enough to crawl through, single file.' }
];

// ---------------------------------------------------------------------------
// The app's own rules, checked before anything is written
// ---------------------------------------------------------------------------

const by = new Map(TILES.map((t) => [t.key, t]));
if (by.size !== TILES.length) throw new Error('two tiles share a key');
if (new Set(TILES.map(placeKey)).size !== TILES.length) throw new Error('two tiles at one place');
if (placeKey(TILES[0]) !== '0,0') throw new Error("the first tile isn't in the middle");
for (const t of TILES) {
	if (!isPlace(t.q, t.r)) throw new Error(`${t.key}: no such place`);
	if (!isRegionColor(REGIONS[t.region]?.color)) throw new Error(`${t.key}: no such region`);
	if (!isLock(t.lock ?? 'open')) throw new Error(`${t.key}: no such lock`);
	if (t.title.length > 500 || t.body.length > 200_000 || (t.description ?? '').length > 5000) throw new Error(`${t.key}: too long`);
	for (const n of t.needs ?? []) if (!by.has(n)) throw new Error(`${t.key} needs ${n}, which is not a tile`);
	if ((t.needs?.length ?? 0) && (t.lock ?? 'open') === 'open') throw new Error(`${t.key} has prerequisites but is open`);
	if (t.lock && t.lock !== 'open' && !t.needs?.length) throw new Error(`${t.key} is locked and can never unlock`);
}
const requires = new Map();
for (const t of TILES) {
	if (wouldLoop(requires, t.key, t.needs ?? [])) throw new Error(`${t.key}: prerequisites loop`);
	requires.set(t.key, t.needs ?? []);
}
for (const t of TILES.filter((t) => t.region !== 'caves'))
	for (const c of TILES.filter((c) => c.region === 'caves'))
		if (adjacent(TESSELLATION, t, c)) throw new Error(`${t.key} touches the gameboard at ${c.key}`);
for (const p of PASSAGES)
	if (!adjacent(TESSELLATION, by.get(p.a), by.get(p.b))) throw new Error(`${p.a} and ${p.b} share no side`);

// ---------------------------------------------------------------------------

const sql = postgres(DATABASE_URL, { onnotice: () => {} });
try {
	await sql.begin(async (sql) => {
		const [me] = await sql`
			select u.id, p.id as persona
			from "user" u
			join user_persona up on up.user_id = u.id and up.is_self
			join persona p on p.id = up.persona_id
			where u.email = ${TEST_EMAIL}`;
		if (!me) throw new Error("The test account is missing: run scripts/seed-test-user.mjs first");

		const textId = idFor('text');
		const [there] = await sql`select id from text where id = ${textId}`;
		if (there) {
			console.log('The beadwork is there already: left alone.');
			return;
		}
		await sql`insert into text ${sql({
			id: textId,
			user_id: me.id,
			persona_id: me.persona,
			title: TITLE,
			description: DESCRIPTION,
			tessellation: TESSELLATION,
			production_status: 'draft',
			visibility: 'private',
			comment_policy: 'authors',
			imported_details: sql.json(DETAILS)
		})}`;
		await sql`insert into text_author (text_id, persona_id, position) values (${textId}, ${me.persona}, 0)`;

		const beadId = (key) => idFor(`bead:${key}`);
		for (const [i, t] of TILES.entries()) {
			const paragraph = idFor(`paragraph:${t.key}`);
			await sql`insert into paragraph (id, body, title, description) values (${paragraph}, ${t.body}, ${t.title}, ${t.description ?? null})`;
			await sql`insert into text_item (text_id, position, paragraph_id) values (${textId}, ${i}, ${paragraph})`;
			await sql`insert into bead (id, text_id, q, r, paragraph_id, lock) values (${beadId(t.key)}, ${textId}, ${t.q}, ${t.r}, ${paragraph}, ${t.lock ?? 'open'})`;
		}
		for (const t of TILES)
			for (const n of t.needs ?? []) await sql`insert into bead_prerequisite (bead_id, requires_bead_id) values (${beadId(t.key)}, ${beadId(n)})`;

		for (const [i, p] of PASSAGES.entries()) {
			// a linkage is told from the bead whose id sorts first; these have no direction
			const [a, b] = beadId(p.a) < beadId(p.b) ? [beadId(p.a), beadId(p.b)] : [beadId(p.b), beadId(p.a)];
			await sql`insert into linkage (id, text_id, bead_a, bead_b, title, description, direction)
				values (${idFor(`linkage:${i}`)}, ${textId}, ${a}, ${b}, ${p.title}, ${p.description}, 'none')`;
		}

		for (const [key, g] of Object.entries(REGIONS)) {
			await sql`insert into region (id, text_id, title, description, color) values (${idFor(`region:${key}`)}, ${textId}, ${g.title}, ${g.description}, ${g.color})`;
			for (const t of TILES.filter((t) => t.region === key))
				await sql`insert into region_bead (region_id, bead_id) values (${idFor(`region:${key}`)}, ${beadId(t.key)})`;
		}

		const locked = TILES.filter((t) => t.lock && t.lock !== 'open');
		console.log(`Made "${TITLE}": ${TILES.length} tiles (${locked.length} locked, ${locked.filter((t) => t.lock === 'hidden').length} of them hidden), ${PASSAGES.length} linkages, ${Object.keys(REGIONS).length} regions.`);
	});
} finally {
	await sql.end();
}
