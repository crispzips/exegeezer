<!--
    A beadwork's map: its board in miniature, each bead's tile filled with the colour of its region (striped with each of
    their colours if it is in several), beside the list of regions. Drag to pan, scroll to zoom; it opens fitted to all
    the beads. Pointing at a bead names it and its regions; pointing at a region in the list, or choosing it, sets its
    beads apart. A region chosen shows its title and description.

    While writing, regions are made and changed here: "New region", then a chosen region's title and description (edited
    where they stand, saved on leaving them; Escape puts them back), its colour, and a click on a bead to put it in or
    take it out. With no region chosen, a click on a bead shows it, with a box to tick for each region.
    While reading, a click on a bead goes to it on the board.
-->
<script>
	import { tick, untrack } from 'svelte';
	import { Plus, Trash } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { LIMITS } from '#lib/limits.js';
	import { REGION_COLORS, regionColors, regionsByBead } from '#lib/regions.js';
	import { axisLabel, bounds, center, shaved } from '#lib/tiling.js';

	/** @type {{ monocle: import('#lib/monocle/monocle.svelte.js').Monocle }} */
	let { monocle } = $props();
	const { doc, beading } = $derived(monocle);
	const t = $derived(/** @type {import('#lib/tiling.js').Tessellation} */ (doc.tessellation));
	const writing = $derived(beading.writing);
	const open = $derived(beading.mapOpen && !!doc.tessellation);
	const rootTitle = $derived(doc.title.trim() && doc.title.trim() !== 'Untitled' ? doc.title.trim() : 'Unnamed text');

	const colors = $derived(regionColors(doc.regions));
	const byBead = $derived(regionsByBead(doc.regions));
	/** the words of a recanted or burned text are withheld from this reader */
	const withheld = $derived(doc.beads.some((b) => b.kind === 'withheld'));

	/** the region chosen @type {string | null} */
	let chosen = $state(null);
	/** the region pointed at in the list @type {string | null} */
	let pointedRegion = $state(null);
	/** the bead shown beside the map (writing, with no region chosen) @type {string | null} */
	let shownBead = $state(null);
	/** the bead pointed at, and where the pointer is on the stage @type {{ id: string, x: number, y: number } | null} */
	let hover = $state.raw(null);
	const region = $derived(doc.regions.find((g) => g.id === chosen));
	const bead = $derived(writing && !region ? doc.beads.find((b) => b.id === shownBead) : undefined);
	/** the region whose beads are set apart */
	const lit = $derived(doc.regions.find((g) => g.id === pointedRegion) ?? region);
	const litBeads = $derived(lit ? new Set(lit.beads) : null);

	/** @param {import('#lib/server/beadwork.js').Region} g */
	const regionName = (g) => g.title || (withheld ? `[${doc.standing.productionStatus}]` : 'Untitled region');
	/** @param {string} id */
	const fill = (id) => `var(--color-${colors.get(id)})`;

	/** a bead, named in few words @param {import('#lib/server/beadwork.js').Bead} b */
	function named(b) {
		const words = b.kind === 'paragraph' ? b.title || b.text || 'Empty paragraph' : b.kind === 'withheld' ? `[${doc.standing.productionStatus}]` : b.kind === 'locked' ? 'Locked' : b.kind === 'shrouded' ? 'In the fog' : b.state === 'confidential' ? 'Confidential' : b.title;
		return words.length > 60 ? `${words.slice(0, 60).trimEnd()}…` : words;
	}
	const count = (/** @type {number} */ n) => `${n} ${n === 1 ? 'bead' : 'beads'}`;

	// ---- the tiles ----

	const outline = (/** @type {{ q: number, r: number }} */ p) => {
		const [cx, cy] = center(t, p);
		const k = 1 - 4 / bounds(t, p).width;
		return shaved(t, p).map(([x, y]) => `${cx + (x - cx) * k},${cy + (y - cy) * k}`).join(' ');
	};

	/** the name of the stripes for a set of colours @param {string[]} names */
	const mixId = (names) => `region-mix-${names.join('-')}`;
	/** each set of colours some bead needs striped */
	const mixes = $derived([...new Map([...byBead.values()].filter((l) => l.length > 1).map((l) => l.map((g) => /** @type {string} */ (colors.get(g.id)))).map((names) => [mixId(names), names]))]);
	/** how many times a tile's colours repeat across it */
	const REPEATS = 2;

	/** @param {string} id a bead */
	function paint(id) {
		const list = byBead.get(id);
		if (!list) return 'var(--color-taupe2)';
		return list.length === 1 ? fill(list[0].id) : `url(#${mixId(list.map((g) => /** @type {string} */ (colors.get(g.id))))})`;
	}

	// ---- the camera ----

	const MAX = 3;
	let width = $state(0);
	let height = $state(0);
	let view = $state({ x: 0, y: 0, k: 1 });
	/** @type {HTMLDivElement | undefined} */
	let stage = $state();

	function fit() {
		if (!width || !height || !doc.beads.length) return;
		const boxes = doc.beads.map((p) => bounds(t, p));
		const left = Math.min(...boxes.map((b) => b.x));
		const top = Math.min(...boxes.map((b) => b.y));
		const right = Math.max(...boxes.map((b) => b.x + b.width));
		const bottom = Math.max(...boxes.map((b) => b.y + b.height));
		const k = Math.max(0.02, Math.min(0.8, (width - 48) / (right - left), (height - 48) / (bottom - top)));
		view = { k, x: width / 2 - ((left + right) / 2) * k, y: height / 2 - ((top + bottom) / 2) * k };
	}

	// fitted when it opens and when its room changes (not as regions change)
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
		if (!writing) {
			dialogEl?.close();
			beading.board?.show(id);
		} else if (region) beading.toggleInRegion(region.id, id);
		else shownBead = shownBead === id ? null : id;
	}

	/** @param {KeyboardEvent} e @param {string} id */
	function keyed(e, id) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		pick(id);
	}

	// ---- the chosen region's words, edited where they stand ----

	/** which words are being changed @type {{ id: string, field: 'title' | 'description' } | null} */
	let editing = $state.raw(null);
	/** what they have been changed to. (Kept apart: the field is still read as it goes) */
	let draft = $state('');

	/** @param {import('#lib/server/beadwork.js').Region} g @param {'title' | 'description'} field */
	function edit(g, field) {
		draft = g[field];
		editing = { id: g.id, field };
	}

	function save() {
		const done = editing;
		if (!done) return;
		editing = null;
		const had = doc.regions.find((g) => g.id === done.id);
		const words = draft.trim();
		if (had && writing && words !== had[done.field]) beading.editRegion(done.id, { [done.field]: words });
	}

	/** @param {KeyboardEvent} e */
	function editKeys(e) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			editing = null;
		} else if (e.key === 'Enter' && (editing?.field === 'title' || e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			save();
		}
	}

	/** @param {HTMLInputElement | HTMLTextAreaElement} node */
	const focused = (node) => {
		node.focus();
		node.setSelectionRange(node.value.length, node.value.length);
	};

	/** @param {string | null} id */
	function choose(id) {
		save();
		shownBead = null;
		chosen = chosen === id ? null : id;
	}

	/** a new region is chosen, with the cursor in its title */
	async function add() {
		save();
		const id = await beading.addRegion();
		if (!id) return;
		chosen = id;
		shownBead = null;
		draft = '';
		editing = { id, field: 'title' };
	}

	// ---- the window ----

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	$effect(() => {
		if (!dialogEl) return;
		if (open && !dialogEl.open) dialogEl.showModal();
		else if (!open && dialogEl.open) dialogEl.close();
	});

	function closed() {
		save();
		beading.mapOpen = false;
		chosen = shownBead = pointedRegion = null;
		hover = null;
	}

	/** (Escape lets go of the chosen region or bead before it closes the map) @param {KeyboardEvent} e */
	function keys(e) {
		if (e.key !== 'Escape' || e.defaultPrevented || (!region && !bead)) return;
		e.preventDefault();
		chosen = shownBead = null;
	}

	const swatch = 'h-7 w-7 shrink-0 cursor-pointer rounded-[35%] border-2 border-taupe1 shadow';
	const ring = 'outline-2 outline-offset-2 outline-accent';
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	bind:this={dialogEl}
	onclose={closed}
	onkeydown={keys}
	onclick={(e) => e.target === dialogEl && dialogEl?.close()}
	class="m-auto h-[85vh] w-[min(94vw,80rem)] overflow-hidden rounded-lg border border-taupe3 bg-taupe1 p-6 text-dark outline-none backdrop:bg-black/40 open:flex open:flex-col"
>
	{#if open}
		<div class="flex shrink-0 items-center justify-between">
			<h2 class="truncate text-base font-semibold">Map of {rootTitle}</h2>
			<button type="button" onclick={() => dialogEl?.close()} aria-label="Close" class="rounded-md px-2 py-1 text-lg leading-none hover:bg-taupe2">×</button>
		</div>
		<p class="mt-1 min-h-4 shrink-0 text-xs text-grey3">
			{#if !writing}Click a bead to go to it. Click a region to see which beads are in it.
			{:else if region}Click a bead to put it in “{regionName(region)}” or take it out. Click the region again to let it go.
			{:else}Choose a region, then click beads to put them in it. With none chosen, a click shows a bead.{/if}
		</p>

		<div class="mt-3 flex min-h-0 flex-1 gap-8">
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
				class="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden rounded-2xl border border-taupe3 bg-taupe1 shadow-lg select-none active:cursor-grabbing"
			>
				{#if !doc.beads.length}
					<p class="absolute inset-0 flex items-center justify-center text-sm text-grey3">No beads to map yet.</p>
				{:else}
					<svg data-picture class="absolute inset-0 h-full w-full" role="group" aria-label="Map of the text's beads">
						<defs>
							{#each mixes as [id, names] (id)}
								<!-- the colours in equal stripes, slanted, with hard edges -->
								<linearGradient {id} x1="0" y1="0" x2={1 / REPEATS} y2={1 / REPEATS} spreadMethod="repeat">
									{#each names as name, i (i)}
										<stop offset={i / names.length} style="stop-color: var(--color-{name})" />
										<stop offset={(i + 1) / names.length} style="stop-color: var(--color-{name})" />
									{/each}
								</linearGradient>
							{/each}
						</defs>
						<g transform="translate({view.x} {view.y}) scale({view.k})">
							{#each doc.beads as b (b.id)}
								{@const inside = byBead.get(b.id)}
								{@const member = !litBeads || litBeads.has(b.id)}
								<polygon
									points={outline(b)}
									data-bead={b.id}
									role="button"
									tabindex="0"
									aria-label="{named(b)}, at {axisLabel(t, b)}{inside ? `, in ${inside.map(regionName).join(', ')}` : ''}"
									aria-pressed={writing ? (region ? region.beads.includes(b.id) : shownBead === b.id) : undefined}
									onclick={() => pick(b.id)}
									onkeydown={(e) => keyed(e, b.id)}
									style="fill: {paint(b.id)}"
									vector-effect="non-scaling-stroke"
									class="cursor-pointer outline-none [stroke-linejoin:round] hover:stroke-accent hover:[stroke-width:3px] focus-visible:stroke-accent focus-visible:[stroke-width:3px] {shownBead === b.id && bead ? 'stroke-accent [stroke-width:3px]' : litBeads && member ? 'stroke-dark [stroke-width:2px]' : 'stroke-taupe4 [stroke-width:1px]'} {member ? '' : 'opacity-40'}"
								/>
							{/each}
						</g>
					</svg>
				{/if}
				{#if hover}
					{@const b = doc.beads.find((x) => x.id === hover?.id)}
					{#if b}
						<div role="tooltip" class="pointer-events-none absolute z-10 w-max max-w-64 rounded-2xl border border-taupe3 bg-taupe1 px-3 py-1.5 text-xs text-taupe5 shadow-lg" style="left: {Math.min(hover.x + 14, Math.max(width - 270, 0))}px; top: {hover.y + 14}px">
							<p class="font-semibold break-words">{named(b)}</p>
							<p class="text-grey3 tabular-nums">{axisLabel(t, b)}</p>
							{#each byBead.get(b.id) ?? [] as g (g.id)}
								<p class="flex items-center gap-1"><span class="h-2.5 w-2.5 shrink-0 rounded-[35%]" style="background: {fill(g.id)}"></span><span class="break-words">{regionName(g)}</span></p>
							{/each}
						</div>
					{/if}
				{/if}
			</div>

			<aside aria-label="Regions" class="flex w-[min(24rem,40%)] shrink-0 flex-col gap-3 rounded-2xl border border-taupe3 bg-taupe1 p-4 shadow-lg">
				<div class="flex shrink-0 items-center justify-between">
					<h3 class="text-sm font-semibold">Regions</h3>
					{#if writing}
						<button type="button" onclick={add} aria-label="New region" use:tip={'New region'} data-tip-place="below" class="inline-flex items-center justify-center rounded-md p-1 hover:bg-taupe2"><Plus /></button>
					{/if}
				</div>
				{#if doc.regions.length}
					<ul class="max-h-[45%] shrink-0 overflow-y-auto p-0.5 text-sm">
						{#each doc.regions as g (g.id)}
							<li>
								<button
									type="button"
									aria-pressed={chosen === g.id}
									onclick={() => choose(g.id)}
									onpointerenter={() => (pointedRegion = g.id)}
									onpointerleave={() => (pointedRegion = null)}
									class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left {chosen === g.id ? 'bg-taupe3' : 'hover:bg-taupe2'}"
								>
									<span class="h-4 w-4 shrink-0 rounded-[35%]" style="background: {fill(g.id)}"></span>
									<span class="min-w-0 flex-1 truncate {g.title ? '' : 'text-grey3'}">{regionName(g)}</span>
									<span class="shrink-0 text-xs text-grey3 tabular-nums">{count(g.beads.length)}</span>
								</button>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="text-sm text-grey3">There are no regions yet.</p>
				{/if}

				<div class="min-h-0 flex-1 overflow-y-auto border-t border-taupe3 p-0.5 pt-3 text-sm">
					{#if region}
						<div class="flex flex-col gap-3">
							{#if !writing}
								<h4 class="text-base font-semibold break-words">{regionName(region)}</h4>
								{#if region.description}<p class="break-words whitespace-pre-wrap">{region.description}</p>{/if}
							{:else}
								{#if editing?.id === region.id && editing.field === 'title'}
									<input bind:value={draft} {@attach focused} onblur={save} onkeydown={editKeys} maxlength={LIMITS.regionTitle} aria-label="Region title" placeholder="Title" class="w-full rounded-md px-2 py-1 text-base font-semibold" />
								{:else}
									<h4><button type="button" onclick={() => edit(region, 'title')} aria-label="Edit title: {regionName(region)}" class="w-full cursor-text rounded-md px-2 py-1 text-left text-base font-semibold break-words hover:bg-taupe2 {region.title ? '' : 'text-grey3'}">{regionName(region)}</button></h4>
								{/if}
								{#if editing?.id === region.id && editing.field === 'description'}
									<textarea bind:value={draft} {@attach focused} onblur={save} onkeydown={editKeys} maxlength={LIMITS.regionDescription} rows="4" aria-label="Region description" placeholder="Description" class="w-full rounded-md px-2 py-1"></textarea>
								{:else}
									<button type="button" onclick={() => edit(region, 'description')} aria-label="Edit description" class="w-full cursor-text rounded-md px-2 py-1 text-left break-words whitespace-pre-wrap hover:bg-taupe2 {region.description ? '' : 'text-grey3'}">{region.description || 'No description'}</button>
								{/if}
								<div role="radiogroup" aria-label="Colour" class="flex flex-wrap items-center gap-2 px-2">
									<button type="button" role="radio" aria-checked={!region.color} onclick={() => beading.editRegion(region.id, { color: null })} aria-label="Automatic colour" use:tip={'Automatic colour'} data-tip-place="below" class="h-7 shrink-0 cursor-pointer rounded-full border border-taupe3 px-2 text-xs hover:bg-taupe2 {region.color ? '' : ring}">Auto</button>
									{#each REGION_COLORS as name (name)}
										<button type="button" role="radio" aria-checked={region.color === name} onclick={() => beading.editRegion(region.id, { color: name })} aria-label={name} use:tip={name[0].toUpperCase() + name.slice(1)} data-tip-place="below" class="{swatch} {region.color === name ? ring : ''}" style="background: var(--color-{name})"></button>
									{/each}
								</div>
								<div class="flex justify-end">
									<button type="button" onclick={() => beading.requestRemoveRegion(region.id)} aria-label="Delete region" use:tip={'Delete region'} class="inline-flex items-center justify-center rounded-md p-1 hover:bg-taupe2"><Trash /></button>
								</div>
							{/if}
						</div>
					{:else if bead}
						<div class="flex flex-col gap-3">
							<div class="px-2">
								<p class="text-xs text-grey3 tabular-nums">{axisLabel(t, bead)}</p>
								{#if bead.kind === 'paragraph'}
									{#if bead.title}<p class="font-semibold break-words">{bead.title}</p>{/if}
									<p class="break-words whitespace-pre-wrap {bead.text ? '' : 'text-grey3'}">{bead.text || 'Empty paragraph'}</p>
								{:else}
									<p class="font-semibold break-words">{named(bead)}</p>
								{/if}
							</div>
							{#if doc.regions.length}
								<fieldset class="flex flex-col gap-1 px-2">
									<legend class="mb-1 text-grey3">In regions</legend>
									{#each doc.regions as g (g.id)}
										<label class="flex items-center gap-2">
											<input type="checkbox" checked={g.beads.includes(bead.id)} onchange={() => beading.toggleInRegion(g.id, bead.id)} />
											<span class="h-3 w-3 shrink-0 rounded-[35%]" style="background: {fill(g.id)}"></span>
											<span class="break-words">{regionName(g)}</span>
										</label>
									{/each}
								</fieldset>
							{/if}
						</div>
					{:else}
						<p class="px-2 text-grey3">{writing ? 'Choose a region to change it, or a bead to see it.' : 'Choose a region to see what it is.'}</p>
					{/if}
				</div>
			</aside>
		</div>
	{/if}
</dialog>
