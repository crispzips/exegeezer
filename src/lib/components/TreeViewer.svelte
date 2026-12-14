<!-- Tree view: the text's hierarchy (the text, its sections, their paragraphs) in one of the d3 layouts chosen in the menu column.
     Selected paragraphs are read, as bare text, in a paragraph viewer that slides out at the right, the graph shrinking beside it.
     In writing mode sections can be selected too, and the viewer shows every editable field of what is selected, each edited in place. -->
<script>
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { X, ChevronsDownUp, ChevronsUpDown } from '@boxicons/svelte';
	import { tip, menuTip } from '#lib/utilities/menuTip.svelte.js';
	import { DRAW, FITTED, foldKeys, treeOf } from '#lib/utilities/treeLayouts.js';
	import { definitionsOf, renderMarkdown } from '#lib/utilities/renderMarkdown.js';
	import { findPosition, indexInfo } from '#lib/utilities/editText.js';
	import { LIMITS } from '#lib/limits.js';
	import TreeField from '#lib/components/TreeField.svelte';

	/**
	 * @type {{
	 *   paragraphs: import('#lib/utilities/buildSections.js').Paragraph[],
	 *   title: string,
	 *   layout: import('#lib/utilities/treeLayouts.js').TreeLayout,
	 *   markdown?: boolean,
	 *   onfocusitem?: (id: string) => void,
	 *   empty?: string,
	 *   editing?: boolean,
	 *   list?: import('#lib/utilities/buildSections.js').Paragraph[],
	 *   onedit?: (edit: { id: string, text?: string, title?: string, description?: string }) => void,
	 *   onrename?: (change: { id: string, title: string }) => void,
	 *   onmove?: (id: string, position: number) => void,
	 *   previewing?: string
	 * }}
	 * `previewing` is the id of the text when it is only being previewed (see textStatus.js): a preview without sections, or with just one, first shows every paragraph. `editing` (writing mode): sections are selectable too, and the viewer edits what is selected. `list` is the whole
	 * text (front and back matter included), which the position indices count in.
	 */
	let { paragraphs, title, layout, markdown = false, onfocusitem, empty = '', editing = false, list = paragraphs, onedit, onrename, onmove, previewing = '' } = $props();

	let width = $state(0);
	let height = $state(0);
	/** @type {SVGSVGElement | undefined} */
	let svg = $state();
	const data = $derived(treeOf(paragraphs, title));
	const fitted = $derived(FITTED.has(layout));

	/** opened bundles and folded sections, by key (kept across layouts and redraws) */
	const toggled = new SvelteSet();
	/** the selected paragraphs (and, in writing mode, sections), by id */
	const selected = new SvelteSet();
	/** the icicle's zoomed-in section: kept by the icicle as it zooms, read when it is drawn again */
	const zoom = { id: /** @type {string | null} */ (null) };
	const isSection = (/** @type {{ level?: number }} */ p) => (p.level ?? 0) > 0;
	/** the selected paragraphs (and sections, while writing), in the text's order */
	const chosen = $derived(paragraphs.filter((p) => selected.has(p.id) && (editing || !isSection(p))));
	// sections are selected only for writing: leaving writing mode lets them go
	$effect(() => {
		if (editing) return;
		untrack(() => {
			for (const p of paragraphs) if (isSection(p) && selected.has(p.id)) selected.delete(p.id);
		});
	});
	/** each paragraph's (and section's) ancestry: the text's title, then every section it is in, outermost first */
	const ancestry = $derived.by(() => {
		/** @type {Record<string, { id: string, name: string, color: string }[]>} */
		const map = {};
		/** @param {import('#lib/utilities/treeLayouts.js').TreeDatum} d @param {{ id: string, name: string, color: string }[]} path */
		const walk = (d, path) => {
			if (d.kind === 'paragraph') return void (map[d.id] = path);
			if (d.kind === 'section') map[d.id] = path;
			const here = [...path, { id: d.id, name: d.name, color: d.color }];
			d.children?.forEach((c) => walk(c, here));
		};
		walk(data, []);
		return map;
	});
	/** the text's footnote and reference definitions, so a selected paragraph's marks resolve */
	const defs = $derived(markdown ? definitionsOf(paragraphs) : undefined);

	const toggle = (/** @type {SvelteSet<string>} */ set, /** @type {string} */ key) => (set.has(key) ? set.delete(key) : set.add(key));
	/** a click on a paragraph (or, while writing, a section) selects it alone; with Cmd/Ctrl (`more`) it is added to the selection, or let go if it was in it */
	const onselect = (/** @type {string} */ id, /** @type {boolean} */ more) => {
		if (more) toggle(selected, id);
		else {
			selected.clear();
			selected.add(id);
		}
		if (selected.has(id)) onfocusitem?.(id);
	};
	/** fold every section and close every bundle: only the top-level sections show */
	const collapseAll = () => {
		toggled.clear();
		for (const k of foldKeys(data).sections) toggled.add(k);
		zoom.id = null;
	};
	/** unfold every section and open every bundle: every paragraph shows */
	const expandAll = () => {
		toggled.clear();
		for (const k of foldKeys(data).bundles) toggled.add(k);
	};

	/** the position indices shown for a paragraph or a section, with their names */
	const INDICES = /** @type {const} */ ({
		paragraph: [
			['originalIndex', 'Original index'],
			['paragraphIndex', 'Paragraph index'],
			['sectionIndex', 'Section index (of its section)'],
			['hierarchicalIndex', 'Hierarchical index (of its section)']
		],
		section: [
			['originalIndex', 'Original index'],
			['sectionIndex', 'Section index'],
			['hierarchicalIndex', 'Hierarchical index']
		]
	});
	/** an index that names no place, by item and index: shown under its field until another move */
	let badIndex = $state(/** @type {Record<string, string>} */ ({}));
	/**
	 * An index edited: move the item to the place that gives it that value (the other indices follow), or say there is none.
	 * @param {string} id @param {'originalIndex' | 'paragraphIndex' | 'sectionIndex' | 'hierarchicalIndex'} field @param {string} value
	 */
	const reindex = (id, field, value) => {
		const at = list.findIndex((p) => p.id === id);
		const next = findPosition(list, id, field, value.trim(), at);
		if (next === null) return void (badIndex = { [id + field]: 'No such position' });
		badIndex = {};
		if (next !== at) onmove?.(id, next);
	};

	/** the previewed text already opened out (each is opened once, then left as the user sets it) */
	let opened = '';
	// a previewed text with no sections, or only one, has nothing but bundles of paragraphs to fold: they start open, so the paragraphs show
	$effect(() => {
		const id = previewing;
		const d = data;
		if (!id || id === untrack(() => opened) || !d.children) return;
		opened = id;
		const { sections, bundles } = foldKeys(d);
		if (sections.length <= 1) untrack(() => bundles.forEach((k) => toggled.add(k)));
	});

	// drawn again whenever the text, the layout, the pane's size, what is open or what is selected changes;
	// while the viewer slides out the pane resizes every frame, so drawing waits for the next frame
	let frame = 0;
	$effect(() => {
		if (!svg || !width || !height) return;
		const [el, d, w, h, draw] = [svg, data, width, height, DRAW[layout]];
		// read here so a change to either draws again
		[...toggled, ...selected, editing];
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(() =>
			untrack(() => {
				el.replaceChildren();
				for (const a of ['viewBox', 'width', 'height', 'style']) el.removeAttribute(a);
				draw(el, d, { width: w, height: h, editing, state: { toggled, selected, zoom }, onselect, ontoggle: (key) => toggle(toggled, key) });
				// a tooltip whose node was drawn over would never hear the pointer leave it
				if (menuTip.owner && !menuTip.owner.isConnected) {
					menuTip.owner = null;
					menuTip.text = '';
				}
			})
		);
		return () => cancelAnimationFrame(frame);
	});
</script>

{#if paragraphs.length}
	<div class="flex h-full w-full">
		<div class="relative h-full min-w-0 flex-1">
			<div bind:clientWidth={width} bind:clientHeight={height} class="h-full w-full {fitted ? 'overflow-hidden' : 'overflow-auto'}">
				<svg bind:this={svg} class="block" role="img" aria-label="{title || 'The text'}: tree"></svg>
			</div>
			<!-- fold everything or open everything: in the pane's bottom right corner, one above the other -->
			<div class="absolute right-3 bottom-3 flex flex-col gap-1">
				<button onclick={collapseAll} aria-label="Collapse all" use:tip={'Collapse all'} class="inline-flex items-center justify-center rounded-md border border-taupe3 bg-taupe1 p-1 text-dark shadow-sm hover:bg-taupe2"><ChevronsDownUp /></button>
				<button onclick={expandAll} aria-label="Expand all" use:tip={'Expand all'} class="inline-flex items-center justify-center rounded-md border border-taupe3 bg-taupe1 p-1 text-dark shadow-sm hover:bg-taupe2"><ChevronsUpDown /></button>
			</div>
		</div>
		<!-- the paragraph viewer: slides out while any paragraph is selected, holding only their words -->
		<aside aria-label={editing ? 'Editing the selection' : 'Selected paragraphs'} aria-hidden={!chosen.length} class="relative h-full shrink-0 overflow-x-hidden overflow-y-auto border-taupe3 transition-[width] duration-300 ease-out {chosen.length ? 'w-1/4 border-l' : 'w-0'}">
			{#if chosen.length}
				<button onclick={() => selected.clear()} data-symbolism-keep aria-label={editing ? 'Let go of everything selected' : 'Let go of every paragraph'} use:tip={editing ? 'Let go of everything selected' : 'Let go of every paragraph'} class="sticky top-1 float-right mr-1 inline-flex items-center justify-center rounded-md p-0.5 text-dark hover:bg-taupe2"><X width={18} height={18} /></button>
				<div class="flex flex-col gap-6 px-5 py-6">
					{#each chosen as p (p.id)}
						<section aria-label={isSection(p) ? 'Section' : 'Paragraph'}>
							<!-- its ancestry as breadcrumbs: the text, then each section it is in, each in its colour -->
							<nav aria-label="Ancestry" class="mb-1 flex flex-wrap items-center gap-x-1 text-xs leading-snug text-grey3">
								{#each ancestry[p.id] ?? [] as crumb, i (crumb.id)}
									{#if i}<span aria-hidden="true">›</span>{/if}
									<span class="inline-flex items-center gap-1"><span aria-hidden="true" class="inline-block size-2 shrink-0 rounded-full" style="background: {crumb.color}"></span>{crumb.name}</span>
								{/each}
							</nav>
							{#if editing}
								<!-- every field that can be edited: a paragraph's words first, then its metadata; a section's title; then where it stands -->
								{@const info = indexInfo(list, p.id)}
								<div class="flex flex-col gap-3">
									{#if isSection(p)}
										<TreeField label="Title" value={info?.title ?? ''} placeholder="Untitled section" maxlength={LIMITS.section - 7} size="text-base font-semibold" onsave={(v) => onrename?.({ id: p.id, title: v })} />
									{:else}
										<TreeField label="Body" value={p.text} oneLine maxlength={LIMITS.paragraph} placeholder="(blank)" size="para-text" onsave={(v) => onedit?.({ id: p.id, text: v })}>
											{#snippet shown()}
												{#if markdown}
													<!-- eslint-disable-next-line svelte/no-at-html-tags -->
													<div class="md">{@html renderMarkdown(p.text, defs, 'tree' + p.id)}</div>
												{:else}
													<p class="whitespace-pre-wrap">{p.text}</p>
												{/if}
											{/snippet}
										</TreeField>
										<TreeField label="Title" value={p.title ?? ''} maxlength={LIMITS.paragraphTitle} onsave={(v) => onedit?.({ id: p.id, title: v.trim() })} />
										<TreeField label="Description" value={p.description ?? ''} multiline maxlength={LIMITS.paragraphDescription} onsave={(v) => onedit?.({ id: p.id, description: v })} />
									{/if}
									<div role="group" aria-label="Position" class="grid grid-cols-2 gap-x-3 gap-y-2">
										{#each INDICES[isSection(p) ? 'section' : 'paragraph'] as [field, name] (field)}
											<TreeField label={name} value={String(info?.[field] ?? '')} placeholder="–" inputmode={field === 'hierarchicalIndex' ? 'decimal' : 'numeric'} error={badIndex[p.id + field]} onsave={(v) => reindex(p.id, field, v)} />
										{/each}
									</div>
								</div>
							{:else if markdown}
								<!-- markdown-it renders with raw HTML off, so the text's own markup is escaped -->
								<!-- eslint-disable-next-line svelte/no-at-html-tags -->
								<div class="md para-text">{@html renderMarkdown(p.text, defs, 'tree' + p.id)}</div>
							{:else}
								<p class="para-text whitespace-pre-wrap">{p.text}</p>
							{/if}
						</section>
					{/each}
				</div>
			{/if}
		</aside>
	</div>
{:else}
	<div class="flex h-full items-center justify-center text-grey3">{empty}</div>
{/if}
