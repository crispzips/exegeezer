<!--
    The initial tiles of a foggy beadwork, chosen on a map of its beads: the same map as BeadMap's (drag to pan, scroll to
    zoom, opened fitted to every bead; pointing at a bead names it and gives its place), but a click on a bead makes it an
    initial tile (outlined and filled) or not, instead of putting it in a region. Everything else is shrouded in fog until
    a reader reaches it (see fog.js). A modal of its own, for the settings: Done keeps the choice (at least one tile is
    needed), Cancel puts back what was there.
-->
<script>
	import { tick, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { axisLabel, bounds, center, shaved } from '#lib/tiling.js';

	/**
	 * @type {{
	 *   open: boolean,
	 *   tessellation: import('#lib/tiling.js').Tessellation,
	 *   beads: { id: string, q: number, r: number, name: string }[],
	 *   chosen: string[],
	 *   ondone: (ids: string[]) => void,
	 *   oncancel: () => void
	 * }}
	 */
	let { open, tessellation: t, beads, chosen, ondone, oncancel } = $props();
	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	const picked = new SvelteSet();
	/** the bead pointed at, and where the pointer is on the stage @type {{ id: string, x: number, y: number } | null} */
	let hover = $state.raw(null);

	$effect(() => {
		const el = dialogEl;
		if (!el) return;
		if (open && !el.open) {
			untrack(() => {
				picked.clear();
				for (const id of chosen) picked.add(id);
				hover = null;
			});
			el.showModal();
		} else if (!open && el.open) el.close();
	});

	/** @param {{ q: number, r: number }} p */
	const outline = (p) => {
		const [cx, cy] = center(t, p);
		const k = 1 - 4 / bounds(t, p).width;
		return shaved(t, p).map(([x, y]) => `${cx + (x - cx) * k},${cy + (y - cy) * k}`).join(' ');
	};

	// ---- the camera ----

	const MAX = 3;
	let width = $state(0);
	let height = $state(0);
	let view = $state({ x: 0, y: 0, k: 1 });
	/** @type {HTMLDivElement | undefined} */
	let stage = $state();

	function fit() {
		if (!width || !height || !beads.length) return;
		const boxes = beads.map((p) => bounds(t, p));
		const left = Math.min(...boxes.map((b) => b.x));
		const top = Math.min(...boxes.map((b) => b.y));
		const right = Math.max(...boxes.map((b) => b.x + b.width));
		const bottom = Math.max(...boxes.map((b) => b.y + b.height));
		const k = Math.max(0.02, Math.min(0.8, (width - 48) / (right - left), (height - 48) / (bottom - top)));
		view = { k, x: width / 2 - ((left + right) / 2) * k, y: height / 2 - ((top + bottom) / 2) * k };
	}

	// fitted when it opens and when its room changes
	$effect(() => {
		if (open && width && height) untrack(() => tick().then(fit));
	});

	/** (a wheel listener has to be able to stop the page scrolling) @param {HTMLElement} node */
	function wheel(node) {
		/** @param {WheelEvent} e */
		const onwheel = (e) => {
			e.preventDefault();
			const box = node.getBoundingClientRect();
			const px = e.clientX - box.left;
			const py = e.clientY - box.top;
			const k = Math.max(0.02, Math.min(MAX, view.k * Math.exp(-e.deltaY * 0.0015)));
			view = { k, x: px - ((px - view.x) * k) / view.k, y: py - ((py - view.y) * k) / view.k };
		};
		node.addEventListener('wheel', onwheel, { passive: false });
		return { destroy: () => node.removeEventListener('wheel', onwheel) };
	}

	/** the press in progress @type {{ x: number, y: number, fromX: number, fromY: number, moved: boolean } | null} */
	let drag = null;
	/** a drag has just ended: the click that follows it is not a click */
	let dragEnded = false;

	/** @param {PointerEvent} e */
	function down(e) {
		if (e.button === 0) drag = { x: e.clientX, y: e.clientY, fromX: view.x, fromY: view.y, moved: false };
	}

	/** @param {PointerEvent} e */
	function move(e) {
		if (!drag) {
			const id = /** @type {HTMLElement | SVGElement | null} */ (/** @type {Element} */ (e.target).closest('[data-bead]'))?.dataset.bead;
			const box = /** @type {HTMLDivElement} */ (stage).getBoundingClientRect();
			hover = id ? { id, x: e.clientX - box.left, y: e.clientY - box.top } : null;
			return;
		}
		const dx = e.clientX - drag.x;
		const dy = e.clientY - drag.y;
		if (!drag.moved) {
			if (Math.hypot(dx, dy) < 4) return;
			drag.moved = true;
			hover = null;
			stage?.setPointerCapture(e.pointerId);
		}
		view = { ...view, x: drag.fromX + dx, y: drag.fromY + dy };
	}

	function up() {
		if (drag?.moved) {
			dragEnded = true;
			setTimeout(() => (dragEnded = false));
		}
		drag = null;
	}

	/** @param {string} id */
	function pick(id) {
		if (dragEnded) return;
		if (picked.has(id)) picked.delete(id);
		else picked.add(id);
	}

	/** @param {KeyboardEvent} e @param {string} id */
	function keyed(e, id) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		pick(id);
	}
</script>

<dialog
	bind:this={dialogEl}
	oncancel={(e) => {
		e.preventDefault();
		oncancel();
	}}
	aria-label="Initial tiles"
	class="m-auto h-[85vh] w-[min(94vw,60rem)] overflow-hidden rounded-lg border border-taupe3 bg-taupe1 p-6 text-dark outline-none backdrop:bg-black/40 open:flex open:flex-col"
>
	{#if open}
		<h2 class="shrink-0 text-base font-semibold">Choose the initial tiles</h2>
		<p class="mt-1 shrink-0 text-xs text-grey3">These tiles are clear when a reader begins; every other tile is shrouded in fog until it is reached. Click a bead to choose it or not.</p>

		<div
			bind:this={stage}
			bind:clientWidth={width}
			bind:clientHeight={height}
			use:wheel
			role="presentation"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={up}
			onpointerleave={() => (hover = null)}
			class="relative mt-3 min-h-0 flex-1 cursor-grab touch-none overflow-hidden rounded-2xl border border-taupe3 bg-taupe1 shadow-lg select-none active:cursor-grabbing"
		>
			{#if !beads.length}
				<p class="absolute inset-0 flex items-center justify-center text-sm text-grey3">No beads to choose from yet.</p>
			{:else}
				<svg class="absolute inset-0 h-full w-full" role="group" aria-label="Map of the text's beads">
					<g transform="translate({view.x} {view.y}) scale({view.k})">
						{#each beads as b (b.id)}
							<polygon
								points={outline(b)}
								data-bead={b.id}
								role="checkbox"
								aria-checked={picked.has(b.id)}
								tabindex="0"
								aria-label="{b.name}, at {axisLabel(t, b)}"
								onclick={() => pick(b.id)}
								onkeydown={(e) => keyed(e, b.id)}
								vector-effect="non-scaling-stroke"
								class="cursor-pointer outline-none [stroke-linejoin:round] hover:stroke-accent hover:[stroke-width:3px] focus-visible:stroke-accent focus-visible:[stroke-width:3px] {picked.has(b.id) ? 'fill-accent/40 stroke-accent [stroke-width:3px]' : 'fill-taupe2 stroke-taupe4 [stroke-width:1px]'}"
							/>
						{/each}
					</g>
				</svg>
			{/if}
			{#if hover}
				{@const b = beads.find((x) => x.id === hover?.id)}
				{#if b}
					<div role="tooltip" class="pointer-events-none absolute z-10 w-max max-w-64 rounded-2xl border border-taupe3 bg-taupe1 px-3 py-1.5 text-xs text-taupe5 shadow-lg" style="left: {Math.min(hover.x + 14, Math.max(width - 270, 0))}px; top: {hover.y + 14}px">
						<p class="font-semibold break-words">{b.name}</p>
						<p class="text-grey3 tabular-nums">{axisLabel(t, b)}</p>
						<p class="text-grey3">{picked.has(b.id) ? 'Initial tile' : 'In the fog at first'}</p>
					</div>
				{/if}
			{/if}
		</div>

		<div class="mt-3 flex shrink-0 items-center justify-between gap-2 text-sm">
			<p class="text-grey3">{picked.size} chosen</p>
			<div class="flex gap-2">
				<button type="button" onclick={oncancel} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Cancel</button>
				<button type="button" disabled={!picked.size} onclick={() => ondone([...picked])} class="rounded-md bg-accent px-3 py-1.5 font-medium text-on-accent hover:bg-accent/90 disabled:opacity-50">Done</button>
			</div>
		</div>
	{/if}
</dialog>
