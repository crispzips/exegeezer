<script>
	import { tick } from 'svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { ArrowInDownRightSquare, Cut, Lock, LockOpen, TrashX } from '@boxicons/svelte';

	/**
	 * The editor menu of the paragraph or section under the pointer: small circles, one under another, inside the item's
	 * top right corner. It is positioned from the target's on-screen box (fixed), so scrolling panes cannot clip it. The
	 * first button, Expand, opens the item in the editor modal (`onexpand`, given the item's current on-screen box so the
	 * modal can grow out of it). The last is Delete: for a paragraph it asks to delete it; for a section it opens a
	 * drop-down offering "this section only" or "this section and all its descendants". Choosing either calls
	 * `ondelete`, and the caller then asks for confirmation.
	 *
	 * @type {{
	 *   hover: import('#lib/utilities/editHover.svelte.js').EditHover,
	 *   ondelete: (req: { id: string, kind: 'paragraph' | 'section', scope?: 'only' | 'tree' }) => void,
	 *   onexpand?: (req: { id: string, kind: 'paragraph' | 'section', from: DOMRect }) => void,
	 *   split?: import('#lib/utilities/splitCursor.svelte.js').SplitCursor,
	 *   onsplit?: (split: { id: string, at: number }) => void,
	 *   textOf?: (id: string) => string,
	 *   lock?: import('#lib/monocle/paragraphLocks.svelte.js').ParagraphLocks
	 * }}
	 *
	 * With `split`, `onsplit` and `textOf`, a paragraph's menu also has Split (scissors): it starts choosing where to cut the paragraph (a
	 * cursor in the paragraph itself, see `SplitCursor`), and while that goes on the menu stays on that paragraph, whatever the pointer
	 * does, with a button that says "Select breakpoint" (inert) until the cursor is placed, then "Split here".
	 */
	let { hover, ondelete, onexpand = undefined, split = undefined, onsplit = undefined, textOf = undefined, lock = undefined } = $props();

	/** how far in from the item's edges the menu sits */
	const INSET = 4;
	// plain icons, no enclosing circle: under the pointer one takes the theme's accent, faded
	const button = 'inline-flex items-center justify-center rounded-md p-0.5 transition-colors hover:bg-[color-mix(in_srgb,var(--color-accent)_var(--accent-fade,30%),transparent)] [[data-theme=dark]_&]:hover:text-dark';
	/** a button while its drop-down is open, or pressed: shaded as under the pointer */
	const held = 'bg-[color-mix(in_srgb,var(--color-accent)_var(--accent-fade,30%),transparent)]!';

	function expand() {
		if (!target) return;
		const { id, kind, el } = target;
		const from = el.getBoundingClientRect();
		hover.clear();
		onexpand?.({ id, kind, from });
	}

	/** a paragraph is being split (the menu shows its split button, and lies below it) */
	const splitting = $derived(!!split?.id && split.id === target?.id);
	/** the item the menu is for: the one under the pointer or, while a paragraph is being split, that one */
	const target = $derived.by(() => {
		if (!split?.id) return hover.target;
		const el = document.querySelector(`[data-para="${CSS.escape(split.id)}"], [data-node="${CSS.escape(split.id)}"]`);
		return el instanceof HTMLElement ? { id: split.id, kind: /** @type {const} */ ('paragraph'), el } : hover.target;
	});
	let menuOpen = $state(false);
	/** @type {HTMLDivElement | undefined} */
	let menuEl = $state();
	let pos = $state({ top: 0, left: 0 });

	/** Put the menu in the corner of what shows of its item, which may run out of the box it scrolls in. @param {HTMLElement} el */
	function place(el) {
		const r = el.getBoundingClientRect();
		const clip = el.parentElement?.closest('.overflow-auto, .overflow-y-auto')?.getBoundingClientRect();
		const top = Math.max(r.top, clip?.top ?? 0);
		const right = Math.min(r.right, clip?.right ?? window.innerWidth);
		const left = right - (menuEl?.offsetWidth ?? 20) - INSET;
		if (splitting) {
			// choosing where to split: the menu lies in a row just beneath the paragraph (above it when there is no room), clear of its words
			const h = menuEl?.offsetHeight ?? 24;
			const below = Math.min(r.bottom, clip?.bottom ?? window.innerHeight) + INSET;
			pos = { top: below + h > window.innerHeight ? Math.max(r.top - h - INSET, 0) : below, left };
			return;
		}
		pos = { top: top + INSET, left };
	}

	// Follow the target, keeping to its corner as it changes size (a section opening, a paragraph being typed into);
	// close the drop-down when the target changes. The item is measured once the page has settled.
	$effect(() => {
		if (!target) return;
		menuOpen = false;
		void splitting;
		const t = target;
		tick().then(() => {
			if (hover.target === t) place(t.el);
		});
		const sizes = new ResizeObserver(() => place(t.el));
		sizes.observe(t.el);
		if (menuEl) sizes.observe(menuEl);
		return () => sizes.disconnect();
	});

	/** @param {'only' | 'tree' | undefined} scope */
	function choose(scope) {
		if (!target) return;
		const { id, kind } = target;
		menuOpen = false;
		hover.clear();
		ondelete({ id, kind, scope });
	}
</script>

<!-- Any scroll moves the items out from under a fixed menu, so drop it -->
<svelte:window onscrollcapture={() => hover.clear()} />

{#if target}
	<div
		bind:this={menuEl}
		role="toolbar"
		aria-label={target.kind === 'section' ? 'Section editor' : 'Paragraph editor'}
		tabindex="-1"
		onpointerenter={() => hover.hold()}
		onpointerleave={() => hover.leave()}
		class="fixed z-40 flex {splitting ? 'flex-row items-center gap-1' : 'flex-col items-center gap-0.5'}"
		style="top: {pos.top}px; left: {pos.left}px"
	>
		{#if onexpand}
			<button
				type="button"
				aria-label={target.kind === 'section' ? 'Expand section' : 'Expand paragraph'}
				use:tip={'Expand'}
				onclick={expand}
				class="{button} text-dark"
			>
				<ArrowInDownRightSquare width={18} height={18} />
			</button>
		{/if}
		{#if split && onsplit && textOf && target.kind === 'paragraph'}
			{#if split.id !== target.id}
				<button type="button" aria-label="Split paragraph" use:tip={'Split'} onclick={() => split.start(target.id, textOf(target.id))} class="{button} text-dark">
					<Cut width={18} height={18} />
				</button>
			{:else if split.at === null}
				<button type="button" disabled aria-disabled="true" class="rounded-md bg-accent px-2 py-0.5 text-xs whitespace-nowrap text-on-accent opacity-50">Select breakpoint</button>
			{:else}
				<button type="button" disabled={!split.ok} onclick={() => {
					const at = split.at;
					if (at === null) return;
					const id = target.id;
					split.cancel();
					onsplit({ id, at });
				}} class="rounded-md bg-accent px-2 py-0.5 text-xs whitespace-nowrap text-on-accent hover:bg-accent/75 disabled:opacity-50 disabled:hover:bg-accent">Split here</button>
			{/if}
		{/if}
		<div class="relative flex">
			<button
				type="button"
				aria-label={target.kind === 'section' ? 'Delete section' : 'Delete paragraph'}
				use:tip={'Delete'}
				aria-haspopup={target.kind === 'section' ? 'menu' : undefined}
				aria-expanded={target.kind === 'section' ? menuOpen : undefined}
				onclick={() => (target.kind === 'section' ? (menuOpen = !menuOpen) : choose(undefined))}
				class="{button} text-red {menuOpen ? held : ''}"
			>
				<TrashX width={18} height={18} />
			</button>

			{#if menuOpen && target.kind === 'section'}
				<div
					role="menu"
					class="absolute right-0 top-full z-50 mt-1 w-max raised rounded-md py-1 shadow-lg"
				>
					<button role="menuitem" onclick={() => choose('only')} class="block w-full px-4 py-2 text-left text-sm text-dark hover:bg-taupe2">
						Delete just this section
					</button>
					<button role="menuitem" onclick={() => choose('tree')} class="block w-full px-4 py-2 text-left text-sm text-dark hover:bg-taupe2">
						Delete this section and all its descendants
					</button>
				</div>
			{/if}
		</div>
		{#if lock && target.kind === 'paragraph'}
			{@const locked = lock.is(target.id)}
			<!-- under Delete: a locked paragraph shows its lock, which only the author who locked it opens -->
			<button
				type="button"
				aria-label={locked ? 'Unlock paragraph' : 'Lock paragraph'}
				aria-pressed={locked}
				use:tip={locked ? 'Unlock' : 'Lock'}
				onclick={() => lock.toggle(target.id)}
				class="{button} text-dark {locked ? held : ''}"
			>
				{#if locked}<Lock width={18} height={18} />{:else}<LockOpen width={18} height={18} />{/if}
			</button>
		{/if}
	</div>
{/if}
