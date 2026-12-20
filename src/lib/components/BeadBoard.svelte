<!--
    A beadwork's board: its beads as tiles of its tessellation, with their corners shaved off, and the linkages across
    the sides they share. Under each tile, its place is coloured for the region its bead is in (striped, for several), and the tile
    faintly tinted; regions are made and filled on the map, BeadMap. Beads, and the empty places outlined or pointed at, show their tiles' axis labels. Drag the board to move over it, and scroll (with Cmd or Ctrl, to zoom). Where it can be
    written: press an empty place to put a bead there (the first goes in the middle), drag a bead to another place, and
    press the mark on a shared side, then choose a direction, to link the two beads.
-->
<script>
	import { tick, untrack } from 'svelte';
	import { ArrowOutUpRightSquare, Lock, LockOpen, Trash } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import StatusIcon from '#lib/components/icons/StatusIcon.svelte';
	import { SIDE, axisLabel, bounds, center, corners, openPlaces, placeAt, placeKey, shaved, sharedSide, takesNewBead, textBox, neighbors } from '#lib/tiling.js';
	import { joinNames } from '#lib/textStatus.js';
	import { FOG_BASE, FOG_LAYERS, fogTile } from '#lib/fogTexture.js';
	import { regionColors, regionsByBead } from '#lib/regions.js';

	/** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
	let { monocle } = $props();
	const { doc, beading } = $derived(monocle);
	const t = $derived(/** @type {import('#lib/tiling.js').Tessellation} */ (doc.tessellation));
	const writing = $derived(beading.writing);
	const colors = $derived(regionColors(doc.regions));
	const byBead = $derived(regionsByBead(doc.regions));
	/** the name of the stripes for a set of colours @param {string[]} names */
	const mixId = (names) => `board-mix-${names.join('-')}`;
	/** the colours of the regions a bead is in @param {string} id */
	const colorsOf = (id) => (byBead.get(id) ?? []).map((g) => /** @type {string} */ (colors.get(g.id)));
	/** each set of colours some bead needs striped */
	const mixes = $derived([...new Map([...byBead.values()].filter((l) => l.length > 1).map((l) => l.map((g) => /** @type {string} */ (colors.get(g.id)))).map((names) => [mixId(names), names]))]);
	/** what fills a bead's place: its region's colour, or stripes of them @param {string} id */
	const paint = (id) => {
		const names = colorsOf(id);
		return names.length === 1 ? `var(--color-${names[0]})` : `url(#${mixId(names)})`;
	};
	/** a whole place, corners and all @param {{ q: number, r: number }} p */
	const place = (p) => corners(t, p).map(([x, y]) => `${x},${y}`).join(' ');

	const MIN = 0.2;
	const MAX = 2;
	/** the small round buttons over a bead */
	const round = 'flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-taupe3 bg-taupe1 text-dark shadow hover:bg-taupe2';
	/** how far the pointer goes before a press is a drag */
	const SLACK = 5;

	/** @type {HTMLDivElement | undefined} */
	let board = $state();
	let width = $state(0);
	let height = $state(0);
	/** where the board's own (0, 0) is on the page's board area, and how large it is shown */
	let x = $state(0);
	let y = $state(0);
	let zoom = $state(1);

	/**
	 * the press in progress
	 * @type {{ pointer: number, x: number, y: number, fromX: number, fromY: number, bead: string | null, moved: boolean, choosing: boolean } | null}
	 */
	let press = $state.raw(null);
	/** the place a dragged bead is over @type {{ q: number, r: number } | null} */
	let over = $state.raw(null);
	/** the empty place under the pointer, where it can take a bead @type {{ q: number, r: number } | null} */
	let hovered = $state.raw(null);
	/** the bead under the pointer, which shows its remove button while writing @type {string | null} */
	let pointed = $state(null);

	const byPlace = $derived(new Map(doc.beads.map((b) => [placeKey(b), b])));
	/** the empty places outlined while writing: those next to a bead, or the middle of a board with none */
	const offered = $derived(!writing ? [] : doc.beads.length ? openPlaces(t, doc.beads) : [{ q: 0, r: 0 }]);
	/** whether a new bead can go at a place, outlined or not @param {{ q: number, r: number }} p */
	const free = (p) => !byPlace.has(placeKey(p)) && takesNewBead(doc.beads.length, p);
	/** the empty places that show their labels: those outlined, and the one pointed at or dragged over */
	const labelled = $derived.by(() => {
		// (a drag clears what was pointed at, so there is only ever one of the two)
		const at = over ?? (beading.chooser ? null : hovered);
		if (!at) return offered;
		const key = placeKey(at);
		return byPlace.has(key) || offered.some((p) => placeKey(p) === key) ? offered : [...offered, at];
	});
	/** each pair of neighboring beads, once, with their shared side and the linkage across it, if any */
	const sides = $derived.by(() => {
		const links = new Map(doc.linkages.map((l) => [`${l.a} ${l.b}`, l]));
		const out = [];
		for (const a of doc.beads) {
			for (const n of neighbors(t, a)) {
				const b = byPlace.get(placeKey(n));
				if (!b || !(a.id < b.id) || a.kind === 'shrouded' || b.kind === 'shrouded') continue;
				const side = sharedSide(t, a, b);
				if (!side) continue;
				const from = center(t, a);
				const to = center(t, b);
				out.push({
					key: `${a.id} ${b.id}`,
					a,
					b,
					linkage: links.get(`${a.id} ${b.id}`) ?? null,
					middle: side.middle,
					angle: (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI
				});
			}
		}
		return out;
	});

	/** how far inside its place each side of a tile is drawn, in the board's units: more than half its border's width */
	const INSET = 3.5;

	const points = (/** @type {{ q: number, r: number }} */ p) => {
		const [cx, cy] = center(t, p);
		// drawn a little inside its place, so that neighbors stand side by side without their borders merging
		const [a, b] = corners(t, p);
		const k = 1 - INSET / Math.hypot((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cy);
		return shaved(t, p).map(([px, py]) => `${cx + (px - cx) * k},${cy + (py - cy) * k}`).join(' ');
	};

	/** the regions a bead is in, said after what it is @param {string} id */
	const regionsSaid = (id) => {
		const list = byBead.get(id);
		return list ? `, in ${list.map((g) => g.title || 'an untitled region').join(', ')}` : '';
	};

	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'long' });

	const FILLER = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed tempor incididunt labore magna aliqua enim minim veniam nostrud'.split(' ');
	/**
	 * A made-up title, author and date to blur on a confidential bubble. They come from its place alone, so each bubble
	 * keeps its own.
	 * @param {{ q: number, r: number }} p
	 */
	function filler({ q, r }) {
		const n = Math.abs(q * 31 + r * 17);
		const word = (/** @type {number} */ i) => FILLER[(n + i * 7) % FILLER.length];
		const capital = (/** @type {string} */ w) => w[0].toUpperCase() + w.slice(1);
		return {
			title: capital([0, 1, 2, 3, 4].slice(0, 3 + (n % 3)).map(word).join(' ')),
			author: `${capital(word(5))} ${capital(word(6))}`,
			date: day(new Date(Date.UTC(1990 + (n % 30), n % 12, 1 + (n % 28), 12)).toISOString())
		};
	}

	/** the beads are in fog, and the whole board is covered by it (except the tiles that are clear) */
	const fogged = $derived(doc.beads.some((b) => b.kind === 'shrouded'));
	/** the beads drawn: those in the fog are not (the fog is drawn over the whole pane, and a tile under it would show at the edge of the clear ones) */
	const shown = $derived(doc.beads.filter((b) => b.kind !== 'shrouded'));

	/** the fog's tiles, baked once, when there is fog to draw @type {string[]} */
	let fogTiles = $state.raw([]);
	/** how many times longer than its layer's nominal drift the fog takes to move (raise it to slow the fog) */
	const FOG_SLOWNESS = 3.64;
	/** whether the fog drifts: not for those who ask for less motion */
	const drifting = typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
	$effect(() => {
		if (fogged && !fogTiles.length) untrack(() => (fogTiles = FOG_LAYERS.map((l) => fogTile(l.tile))));
	});

	/** what a bead is, said in few words @param {import('#lib/server/beadwork.js').Bead} b */
	const label = (b) =>
		b.kind === 'paragraph'
			? `Paragraph: ${b.title || b.text.slice(0, 80) || 'empty'}`
			: b.kind === 'withheld'
				? `Bead: ${doc.standing.productionStatus}`
				: b.kind === 'shrouded'
					? 'Bead in the fog'
					: b.kind === 'locked'
					? 'Locked bead'
					: b.state === 'confidential'
					? 'Confidential text'
					: b.state === 'open'
						? `Text: ${b.title}`
						: `${b.state === 'burned' ? 'Burned' : 'Recanted'} text: ${b.title}`;

	/** a text bubble whose text has been recanted or burned @param {import('#lib/server/beadwork.js').Bead} b */
	const ghost = (b) => b.kind === 'text' && (b.state === 'recanted' || b.state === 'burned');

	/** a bead, named in few words @param {import('#lib/server/beadwork.js').Bead} b */
	function named(b) {
		if (b.kind === 'withheld') return `[${doc.standing.productionStatus}]`;
		if (b.kind === 'locked') return 'Locked';
		if (b.kind === 'shrouded') return 'In the fog';
		if (b.kind === 'text') return b.state === 'confidential' ? 'Confidential' : b.title;
		return b.title || b.text || 'Empty paragraph';
	}
	/** @param {string} words */
	const short = (words) => (words.length > 40 ? `${words.slice(0, 40).trimEnd()}…` : words);

	/**
	 * The directions a new linkage across a side can be given, in the order offered: none, the two one-way ones (the one
	 * pointing left, or up, first), and both ways.
	 * @param {(typeof sides)[number]} s
	 */
	function choices(s) {
		const toB = { direction: 'ab', name: `Toward “${short(named(s.b))}”` };
		const toA = { direction: 'ba', name: `Toward “${short(named(s.a))}”` };
		const radians = (s.angle * Math.PI) / 180;
		const across = Math.cos(radians);
		const bFirst = Math.abs(across) > 0.01 ? across < 0 : Math.sin(radians) < 0;
		return [{ direction: 'none', name: 'No direction' }, ...(bFirst ? [toB, toA] : [toA, toB]), { direction: 'both', name: 'Both ways' }];
	}

	/** (the button it replaces is gone, so the keyboard goes on from the first choice) @param {HTMLElement} node */
	const focused = (node) => node.focus({ preventScroll: true });

	/** a linkage between two beads, said in few words @param {(typeof sides)[number]} s */
	function sideLabel(s) {
		if (!s.linkage) return 'Link these beads';
		return s.linkage.title || 'Linkage';
	}

	// ---- the board's edge ----

	/**
	 * The board reaches no further than it needs to: the box round all the beads (or the middle place, with none), with room
	 * for the places beside them. It grows as beads are added, which is how the board is made larger.
	 */
	const edge = $derived.by(() => {
		const boxes = (doc.beads.length ? doc.beads : [{ q: 0, r: 0 }]).map((p) => bounds(t, p));
		const room = SIDE[t] * 2;
		return {
			left: Math.min(...boxes.map((b) => b.x)) - room,
			top: Math.min(...boxes.map((b) => b.y)) - room,
			right: Math.max(...boxes.map((b) => b.x + b.width)) + room,
			bottom: Math.max(...boxes.map((b) => b.y + b.height)) + room
		};
	});

	/**
	 * Where the board may sit on the page: on each axis the range of `x` (or `y`) that keeps the board over the whole area
	 * (or, if the board is the smaller, keeps it in the middle, where it stays).
	 * @returns {{ x: [number, number], y: [number, number] }}
	 */
	function limits() {
		/** @param {number} lo @param {number} hi @param {number} size @returns {[number, number]} */
		const axis = (lo, hi, size) => {
			if ((hi - lo) * zoom <= size) {
				const middle = (size - (lo + hi) * zoom) / 2;
				return [middle, middle];
			}
			return [size - hi * zoom, -lo * zoom];
		};
		return { x: axis(edge.left, edge.right, width), y: axis(edge.top, edge.bottom, height) };
	}

	/** @param {number} v @param {[number, number]} range */
	const within = (v, [low, high]) => Math.min(high, Math.max(low, v));

	/** put the board back on the page at once */
	function settleNow() {
		stopMoving();
		const l = limits();
		x = within(x, l.x);
		y = within(y, l.y);
	}

	/**
	 * Move the board by (dx, dy), as far as the pointer or wheel asks while it is on the page, and with more and more
	 * resistance the further past its edge it is pulled, like a stretched band.
	 * @param {number} dx @param {number} dy
	 */
	function pan(dx, dy) {
		const l = limits();
		/** @param {number} v @param {number} d @param {[number, number]} range @param {number} size */
		const pulled = (v, d, [low, high], size) => {
			const over = Math.max(low - v, v - high, 0);
			const outward = (v <= low && d < 0) || (v >= high && d > 0);
			return v + (outward ? d / (1 + over / (size * 0.12)) ** 2 : d);
		};
		x = pulled(x, dx, l.x, width);
		y = pulled(y, dy, l.y, height);
	}

	/** the board's own motion after it is let go @type {{ raf: number, vx: number, vy: number }} */
	const motion = { raf: 0, vx: 0, vy: 0 };
	function stopMoving() {
		cancelAnimationFrame(motion.raf);
		motion.raf = 0;
	}

	/**
	 * Let the board go with a velocity (px/s): it coasts, slowing, and when it is past its edge a spring draws it back, just
	 * short of overshooting.
	 * @param {number} vx @param {number} vy
	 */
	function glide(vx, vy) {
		stopMoving();
		if (!width || !height) return;
		motion.vx = vx;
		motion.vy = vy;
		let last = performance.now();
		const STIFFNESS = 170;
		const DAMPING = 23;
		const FRICTION = 3.5;
		/** @param {number} v @param {number} speed @param {[number, number]} range @param {number} dt @returns {[number, number]} */
		const advance = (v, speed, [low, high], dt) => {
			const target = v < low ? low : v > high ? high : null;
			if (target === null) speed *= Math.exp(-FRICTION * dt);
			else speed += (STIFFNESS * (target - v) - DAMPING * speed) * dt;
			v += speed * dt;
			// (at rest: inside, or all but on the edge)
			if (Math.abs(speed) < 6 && (target === null || Math.abs(target - v) < 0.4)) return [target ?? v, 0];
			return [v, speed];
		};
		/** @param {number} now */
		const step = (now) => {
			const dt = Math.min(0.032, (now - last) / 1000);
			last = now;
			const l = limits();
			[x, motion.vx] = advance(x, motion.vx, l.x, dt);
			[y, motion.vy] = advance(y, motion.vy, l.y, dt);
			motion.raf = motion.vx || motion.vy ? requestAnimationFrame(step) : 0;
		};
		motion.raf = requestAnimationFrame(step);
	}

	// the board's edge moves as beads are added or taken away: the view is drawn back if it is past it
	$effect(() => {
		edge;
		if (width && height) untrack(() => glide(0, 0));
	});

	// ---- the camera ----

	/** show every bead (or the middle of an empty board), no larger than life */
	export function fit() {
		if (!width || !height) return;
		const places = doc.beads.length ? doc.beads : [{ q: 0, r: 0 }];
		const boxes = places.map((p) => bounds(t, p));
		const left = Math.min(...boxes.map((b) => b.x));
		const top = Math.min(...boxes.map((b) => b.y));
		const right = Math.max(...boxes.map((b) => b.x + b.width));
		const bottom = Math.max(...boxes.map((b) => b.y + b.height));
		// (room is left around them for the places next to them)
		zoom = Math.max(MIN, Math.min(1, (width - 80) / (right - left), (height - 80) / (bottom - top)));
		x = width / 2 - ((left + right) / 2) * zoom;
		y = height / 2 - ((top + bottom) / 2) * zoom;
		settleNow();
	}

	/** @param {number} factor @param {number} [atX] @param {number} [atY] the point of the board area that stays put */
	function zoomBy(factor, atX = width / 2, atY = height / 2) {
		const next = Math.max(MIN, Math.min(MAX, zoom * factor));
		stopMoving();
		x = atX - ((atX - x) / zoom) * next;
		y = atY - ((atY - y) / zoom) * next;
		zoom = next;
		settleNow();
	}
	export const zoomIn = () => zoomBy(1.25);
	export const zoomOut = () => zoomBy(0.8);

	/** bring a bead to the middle, near enough to read, and give it the keyboard @param {string} id */
	export function show(id) {
		const b = doc.beads.find((x) => x.id === id);
		if (!b || !width || !height) return;
		const [cx, cy] = center(t, b);
		zoom = Math.max(0.8, Math.min(1.2, zoom));
		x = width / 2 - cx * zoom;
		y = height / 2 - cy * zoom;
		settleNow();
		// (after the window it was asked from has gone, which hands the keyboard back)
		setTimeout(() => /** @type {SVGElement | null | undefined} */ (board?.querySelector(`[data-bead="${id}"]`))?.focus({ preventScroll: true }));
	}

	// a text is shown whole when it is opened (and not moved again as it changes)
	let fitted = false;
	$effect(() => {
		if (width && height && !fitted) {
			fitted = true;
			untrack(() => tick().then(fit));
		}
	});

	/** the place of the board under a point of the window @param {number} clientX @param {number} clientY */
	function placeUnder(clientX, clientY) {
		const box = /** @type {HTMLDivElement} */ (board).getBoundingClientRect();
		return placeAt(t, (clientX - box.left - x) / zoom, (clientY - box.top - y) / zoom);
	}

	/** @param {{ q: number, r: number }} place @param {number} [clientX] @param {number} [clientY] */
	function choose(place, clientX, clientY) {
		const box = /** @type {HTMLDivElement} */ (board).getBoundingClientRect();
		const [cx, cy] = center(t, place);
		beading.linking = null;
		beading.chooser ={ ...place, x: clientX ?? box.left + x + cx * zoom, y: clientY ?? box.top + y + cy * zoom };
	}

	// ---- pointer ----

	/** the last pointer position of a drag of the board, and how fast it was going (px/s) */
	let flick = { x: 0, y: 0, at: 0, vx: 0, vy: 0 };

	/** @param {PointerEvent} e */
	function down(e) {
		if (e.button !== 0 || press) return;
		const target = /** @type {Element} */ (e.target);
		if (target.closest('[data-control]')) return;
		const id = /** @type {HTMLElement | null} */ (target.closest('[data-bead]'))?.dataset.bead ?? null;
		// (a press that closes a choice, of bead or of direction, does nothing else)
		const choosing = !!beading.chooser || !!beading.linking;
		stopMoving();
		flick = { x: e.clientX, y: e.clientY, at: performance.now(), vx: 0, vy: 0 };
		beading.chooser = beading.linking = null;
		press = { pointer: e.pointerId, x: e.clientX, y: e.clientY, fromX: x, fromY: y, bead: id, moved: false, choosing };
	}

	/** @param {PointerEvent} e */
	function move(e) {
		if (!press) {
			const target = /** @type {Element} */ (e.target);
			pointed = /** @type {HTMLElement | null} */ (target.closest('[data-bead]'))?.dataset.bead ?? null;
			const place = writing && !target.closest('[data-control]') ? placeUnder(e.clientX, e.clientY) : null;
			hovered = place && free(place) ? place : null;
			return;
		}
		if (e.pointerId !== press.pointer) return;
		const dx = e.clientX - press.x;
		const dy = e.clientY - press.y;
		if (!press.moved) {
			if (Math.hypot(dx, dy) < SLACK) return;
			press = { ...press, moved: true };
			hovered = null;
			board?.setPointerCapture(e.pointerId);
		}
		if (press.bead && writing) over = placeUnder(e.clientX, e.clientY);
		else {
			const now = performance.now();
			const dt = Math.max(1, now - flick.at) / 1000;
			const sx = e.clientX - flick.x;
			const sy = e.clientY - flick.y;
			pan(sx, sy);
			// (smoothed, so a flick is read over the last few moves)
			flick = { x: e.clientX, y: e.clientY, at: now, vx: 0.6 * (sx / dt) + 0.4 * flick.vx, vy: 0.6 * (sy / dt) + 0.4 * flick.vy };
		}
	}

	/** @param {PointerEvent} e */
	function up(e) {
		if (!press || e.pointerId !== press.pointer) return;
		const done = press;
		const target = over;
		press = null;
		over = null;
		if (done.moved) {
			if (done.bead && writing) {
				if (target) beading.move(done.bead, target);
			} else {
				// (let go while still: it stays put; let go moving: it coasts)
				const still = performance.now() - flick.at > 90;
				glide(still ? 0 : flick.vx, still ? 0 : flick.vy);
			}
			return;
		}
		if (done.bead) beading.beadRequest = { id: done.bead };
		else if (writing && !done.choosing) {
			const place = placeUnder(e.clientX, e.clientY);
			if (free(place)) choose(place, e.clientX, e.clientY);
		}
	}

	function cancel() {
		press = null;
		over = null;
		glide(0, 0);
	}

	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let settling;

	/** (a wheel listener has to be able to stop the page scrolling) @param {HTMLElement} node */
	function wheel(node) {
		/** @param {WheelEvent} e */
		const onwheel = (e) => {
			e.preventDefault();
			beading.chooser = null;
			const box = node.getBoundingClientRect();
			if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-e.deltaY * 0.005), e.clientX - box.left, e.clientY - box.top);
			else {
				stopMoving();
				pan(-e.deltaX, -e.deltaY);
				// (once the wheel or trackpad has stopped, the board is drawn back if it is past its edge)
				clearTimeout(settling);
				settling = setTimeout(() => glide(0, 0), 80);
			}
		};
		node.addEventListener('wheel', onwheel, { passive: false });
		return { destroy: () => node.removeEventListener('wheel', onwheel) };
	}

	/** @param {KeyboardEvent} e @param {() => void} run */
	function keyed(e, run) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		e.stopPropagation();
		run();
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && beading.linking && (beading.linking = null)} />

<!-- the mark in a side's button: a plus where there is no linkage (no direction given), or a direction, turned to run from one bead to the other (a dash for "No direction", among the choices) -->
{#snippet mark(/** @type {string | null} */ direction, /** @type {number} */ angle)}
	<svg viewBox="-12 -12 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate({direction ? angle : 0}deg)">
		{#if !direction}
			<path d="M-6 0H6M0-6V6" />
		{:else if direction === 'ab'}
			<path d="M-7 0H7M2-5 7 0 2 5" />
		{:else if direction === 'ba'}
			<path d="M7 0H-7M-2-5-7 0-2 5" />
		{:else if direction === 'both'}
			<path d="M-7 0H7M2-5 7 0 2 5M-2-5-7 0-2 5" />
		{:else}
			<path d="M-6 0H6" />
		{/if}
	</svg>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={board}
	bind:clientWidth={width}
	bind:clientHeight={height}
	use:wheel
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={cancel}
	onpointerleave={() => ((hovered = null), (pointed = null))}
	class="relative h-full touch-none overflow-hidden select-none {press?.moved ? 'cursor-grabbing' : hovered ? 'cursor-pointer' : 'cursor-grab'}"
>
	<div class="absolute top-0 left-0 origin-top-left" style="transform: translate({x}px, {y}px) scale({zoom})">
		<!-- the tiles -->
		<svg data-picture class="absolute top-0 left-0 overflow-visible" width="1" height="1">
			<defs>
				{#each mixes as [id, names] (id)}
					<!-- the colours in equal stripes, slanted, with hard edges -->
					<linearGradient {id} x1="0" y1="0" x2="0.5" y2="0.5" spreadMethod="repeat">
						{#each names as name, i (i)}
							<stop offset={i / names.length} style="stop-color: var(--color-{name})" />
							<stop offset={(i + 1) / names.length} style="stop-color: var(--color-{name})" />
						{/each}
					</linearGradient>
				{/each}
			</defs>
			<!-- the board itself, which ends here -->
			<rect x={edge.left} y={edge.top} width={edge.right - edge.left} height={edge.bottom - edge.top} rx="40" class="pointer-events-none fill-taupe2/40 stroke-taupe3 [stroke-width:3px]" />
			<!-- the regions: each bead's whole place, under its tile -->
			{#each shown.filter((b) => byBead.has(b.id)) as b (b.id)}
				<polygon points={place(b)} style="fill: {paint(b.id)}" class="pointer-events-none [fill-opacity:0.6]" />
			{/each}
			{#each offered as p (placeKey(p))}
				<polygon
					points={points(p)}
					role="button"
					tabindex="0"
					aria-label="Add a bead at {axisLabel(t, p)}"
					onkeydown={(e) => keyed(e, () => choose(p))}
					class="cursor-pointer fill-transparent stroke-taupe3 outline-none [stroke-dasharray:6_6] [stroke-width:1.5px] focus-visible:stroke-accent focus-visible:[stroke-width:3px]"
				/>
			{/each}
			{#if hovered && !beading.chooser}
				<polygon points={points(hovered)} class="fill-taupe2 opacity-70" />
			{/if}
			{#each shown as b (b.id)}
				<polygon
					points={points(b)}
					data-bead={b.id}
					role="button"
					tabindex="0"
					aria-label="{label(b)}, at {axisLabel(t, b)}{regionsSaid(b.id)}"
					onkeydown={(e) => keyed(e, () => (beading.beadRequest = { id: b.id }))}
					class="cursor-pointer outline-none [stroke-linejoin:round] [stroke-width:4px] hover:stroke-[var(--color-accent)] focus-visible:stroke-accent focus-visible:[stroke-width:6px] {ghost(b) ? 'fill-taupe1 stroke-taupe3 [stroke-dasharray:6_9]' : 'fill-taupe2 stroke-taupe4'} {press?.moved && press.bead === b.id && writing ? 'opacity-40' : ''}"
				/>
			{/each}
			{#each shown.filter((b) => byBead.has(b.id)) as b (b.id)}
				<polygon points={points(b)} style="fill: {paint(b.id)}" class="pointer-events-none [fill-opacity:0.16] {press?.moved && press.bead === b.id && writing ? 'opacity-40' : ''}" />
			{/each}
			{#if over && press?.bead}
				<polygon points={points(over)} class="pointer-events-none fill-transparent [stroke-width:6px] {byPlace.has(placeKey(over)) && byPlace.get(placeKey(over))?.id !== press.bead ? 'stroke-red' : 'stroke-accent'}" />
			{/if}
		</svg>

		<!-- what the beads say -->
		{#each shown as b (b.id)}
			{@const box = textBox(t, b)}
			<div class="pointer-events-none absolute flex flex-col items-center justify-center overflow-hidden text-center text-sm leading-snug text-dark {press?.moved && press.bead === b.id && writing ? 'opacity-40' : ''}" style="left: {box.x}px; top: {box.y}px; width: {box.width}px; height: {box.height}px">
				<div class="flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-hidden">
					{#if b.kind === 'paragraph'}
						<div class="bead-words flex h-full w-full flex-col overflow-hidden break-words [justify-content:safe_center]">
							{#if b.title}<p class="shrink-0 font-semibold">{b.title}</p>{/if}
							{#if b.text}<p class="shrink-0 whitespace-pre-wrap">{b.text.slice(0, 1200)}</p>{:else if !b.title}<p class="text-grey3">Empty paragraph</p>{/if}
						</div>
					{:else if b.kind === 'withheld'}
						<p class="text-grey3">[{doc.standing.productionStatus}]</p>
					{:else if b.kind === 'shrouded'}
						<!-- (under the fog: nothing to show) -->
					{:else if b.kind === 'locked'}
						<span class="flex items-center gap-1 text-grey3"><Lock width={14} height={14} />Locked</span>
					{:else if b.state !== 'confidential'}
						<div class="flex w-full flex-col items-center {ghost(b) ? 'text-grey3' : ''}">
							<p class="line-clamp-4 w-full font-semibold break-words">{b.title}</p>
							{#if b.authors.length}<p class="mt-1 line-clamp-2 w-full break-words"><span class="font-script text-xs">by</span> {joinNames(b.authors)}</p>{/if}
							{#if b.publishedAt}<p class="mt-1 text-xs text-grey3">{day(b.publishedAt)}</p>{/if}
							{#if ghost(b)}
								<p class="mt-2 flex items-center gap-1 text-xs"><StatusIcon status={b.state} />{b.state === 'burned' ? 'Burned' : 'Recanted'}</p>
							{/if}
						</div>
					{:else}
						<!-- nothing of the text is sent to this reader: what is blurred is made up -->
						{@const fake = filler(b)}
						<div class="relative flex h-full w-full items-center justify-center">
							<div aria-hidden="true" class="flex w-full flex-col items-center opacity-70 blur-[5px]">
								<p class="line-clamp-4 w-full font-semibold break-words">{fake.title}</p>
								<p class="mt-1 line-clamp-2 w-full break-words"><span class="font-script text-xs">by</span> {fake.author}</p>
								<p class="mt-1 text-xs text-grey3">{fake.date}</p>
							</div>
							<span class="absolute flex items-center gap-1 font-semibold"><Lock width={14} height={14} />Confidential</span>
						</div>
					{/if}
				</div>
				<p aria-hidden="true" class="shrink-0 text-xs text-grey3 tabular-nums">{axisLabel(t, b)}</p>
			</div>
		{/each}

		<!-- the empty places' labels -->
		{#each labelled as p (placeKey(p))}
			{@const [cx, cy] = center(t, p)}
			<span aria-hidden="true" class="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-sm whitespace-nowrap text-grey3 tabular-nums" style="left: {cx}px; top: {cy}px">{axisLabel(t, p)}</span>
		{/each}

		<!-- the sides the beads share: a coloured circle on one where they are linked (with an arrow if the linkage has a
		direction), and while writing a plus on one where they aren't -->
		{#each sides as s (s.key)}
			{#if (s.linkage || writing) && (s.linkage || beading.linking !== s.key)}
				<button
					type="button"
					data-control
					onclick={() => {
						beading.chooser = null;
						if (s.linkage) beading.linkRequest = { id: s.linkage.id };
						beading.linking = s.linkage ? null : s.key;
					}}
					aria-label="{sideLabel(s)} ({label(s.a)} and {label(s.b)})"
					use:tip={sideLabel(s)}
					data-tip-place="below"
					class="absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border {s.linkage ? 'h-8 w-8 border-accent bg-accent text-on-accent shadow-md' : 'h-6 w-6 border-taupe4 bg-taupe1 text-dark opacity-45 hover:opacity-100 focus-visible:opacity-100'}"
					style="left: {s.middle[0]}px; top: {s.middle[1]}px"
				>
					{#if s.linkage?.direction !== 'none'}{@render mark(s.linkage?.direction ?? null, s.angle)}{/if}
				</button>
			{/if}
		{/each}

		<!-- in place of a side's plus once pressed: the directions to link its beads in (after the other marks, to lie over them) -->
		{#each sides.filter((s) => writing && !s.linkage && beading.linking === s.key) as s (s.key)}
			<div data-control role="group" aria-label="Direction of the linkage" class="absolute flex -translate-x-1/2 -translate-y-1/2 cursor-default gap-1" style="left: {s.middle[0]}px; top: {s.middle[1]}px">
				{#each choices(s) as c, i (c.direction)}
					<button
						type="button"
						{@attach i === 0 ? focused : undefined}
						onclick={() => beading.link(s.a.id, s.b.id, c.direction)}
						aria-label={c.name}
						use:tip={c.name}
						data-tip-place="below"
						class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-accent bg-taupe1 text-dark shadow-md hover:bg-accent hover:text-on-accent focus-visible:bg-accent focus-visible:text-on-accent"
					>
						{@render mark(c.direction, s.angle)}
					</button>
				{/each}
			</div>
		{/each}

		<!-- the pointed-at bead's own buttons: opening a text bubble's text, and while writing removing the bead (a bead's window has them too) -->
		{#if !press && pointed}
			{@const b = doc.beads.find((x) => x.id === pointed)}
			{@const textId = b?.kind === 'text' && b.state !== 'confidential' ? b.textId : null}
			{#if b && (writing || textId)}
				{@const box = textBox(t, b)}
				<div class="absolute flex -translate-x-1/2 gap-1" style="left: {box.x + box.width / 2}px; top: {box.y - 2}px">
					{#if textId}
						<button
							type="button"
							data-control
							data-bead={b.id}
							onclick={() => beading.openText(textId)}
							aria-label="Open in a new tab ({label(b)})"
							use:tip={'Open in a new tab'}
							data-tip-place="below"
							class={round}
						>
							<ArrowOutUpRightSquare width={15} height={15} />
						</button>
					{/if}
					{#if writing}
						<button
							type="button"
							data-control
							data-bead={b.id}
							onclick={() => beading.requestRemove(b.id)}
							aria-label="Remove bead ({label(b)})"
							use:tip={'Remove bead'}
							data-tip-place="below"
							class={round}
						>
							<Trash width={15} height={15} />
						</button>
						{#if b.kind === 'paragraph'}
							{@const locked = doc.locks.is(b.paragraphId)}
							<button
								type="button"
								data-control
								data-bead={b.id}
								onclick={() => doc.locks.toggle(b.paragraphId)}
								aria-label="{locked ? 'Unlock' : 'Lock'} paragraph ({label(b)})"
								aria-pressed={locked}
								use:tip={locked ? 'Unlock' : 'Lock'}
								data-tip-place="below"
								class={round}
							>
								{#if locked}<Lock width={15} height={15} />{:else}<LockOpen width={15} height={15} />{/if}
							</button>
						{/if}
					{/if}
				</div>
			{/if}
		{/if}
	</div>

	<!-- the fog: layers of drifting grey over the whole pane, with the clear tiles cut out of them (the cut-outs run together where
	clear tiles touch, and their edges are soft). It hides what is under it entirely -->
	{#if fogged && fogTiles.length}
		<svg class="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
			<defs>
				<filter id="fog-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14" /></filter>
				<mask id="fog-mask" maskUnits="userSpaceOnUse" x="0" y="0" {width} {height}>
					<rect width={width} height={height} fill="white" />
					<g transform="translate({x} {y}) scale({zoom})" filter="url(#fog-soft)">
						{#each shown as b (b.id)}
							<polygon points={place(b)} fill="black" stroke="black" stroke-width="30" stroke-linejoin="round" />
						{/each}
					</g>
				</mask>
				{#each FOG_LAYERS as l, i (i)}
					<pattern id="fog-layer-{i}" patternUnits="userSpaceOnUse" width={l.size} height={l.size} x={x * l.follow} y={y * l.follow}>
						<image href={fogTiles[i]} width={l.size} height={l.size} />
						{#if drifting}
							<!-- (a tile's own width in a direction brings it back to where it began: the drift has no seam) -->
							<animateTransform attributeName="patternTransform" type="translate" from="0 0" to="{l.drift[0] > 0 ? l.size : -l.size} {l.drift[1] > 0 ? l.size : -l.size}" dur="{(l.size / Math.hypot(...l.drift)) * FOG_SLOWNESS}s" repeatCount="indefinite" />
						{/if}
					</pattern>
				{/each}
			</defs>
			<g mask="url(#fog-mask)">
				<rect {width} {height} fill={FOG_BASE} />
				{#each fogTiles as tile, i (i)}
					<rect {width} {height} fill="url(#fog-layer-{i})" data-tile={tile.length} />
				{/each}
			</g>
		</svg>
	{/if}

	{#if !doc.beads.length && !writing}
		<p class="pointer-events-none absolute inset-0 flex items-center justify-center text-grey3" role="status">There are no beads here yet.</p>
	{/if}
</div>

<style>
	/* long words fade out at the foot of a bead */
	.bead-words {
		mask-image: linear-gradient(to bottom, black calc(100% - 1.5rem), transparent);
	}
</style>
