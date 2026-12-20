<script>
	import { tick, untrack } from 'svelte';
	import MinimapTooltip from '#lib/components/MinimapTooltip.svelte';
	import { sectionColor } from '#lib/utilities/sectionColor.js';
	import EditMenu from '#lib/components/EditMenu.svelte';
	import { EditHover } from '#lib/utilities/editHover.svelte.js';
	import { caretOffsetAt, editable } from '#lib/utilities/editable.js';
	import GapMenu from '#lib/components/GapMenu.svelte';
	import { GapHover } from '#lib/utilities/gapHover.svelte.js';
	import DropTip from '#lib/components/DropTip.svelte';
	import MatterBar from '#lib/components/MatterBar.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { DragDrop, gapLineClass } from '#lib/utilities/dragDrop.svelte.js';
	import { dropAllowed, moveToGap } from '#lib/utilities/editText.js';
		import { linearStops, moveLinear, topmostInView } from '#lib/utilities/readerNav.js';
	import { definitionsOf, emphasizeFirst, isDefinition, plainFirst, renderMarkdown } from '#lib/utilities/renderMarkdown.js';
	import CommentFlow from '#lib/components/CommentFlow.svelte';
	import { isCommentClick } from '#lib/utilities/comments.js';
	import { SwapHorizontal, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown } from '@boxicons/svelte';
	import { SvelteSet } from 'svelte/reactivity';

	/**
	 * A scrolling list of paragraphs with a minimap-style overview column.
	 * The overview appears only when there is text, shows a tiny copy of the whole
	 * text, and keeps a violet marker (centred where possible) on the visible part.
	 * Clicking or dragging in the overview scrolls the main area.
	 *
	 * @type {{
	 *   paragraphs: { id: string, originalIndex: number, text: string, level?: number }[],
	 *   empty?: string,
	 *   synopsis?: boolean,
	 *   focusId?: string | null,
	 *   onfocusitem?: (id: string) => void,
	 *   startEditId?: string | null,
	 *   onnewitem?: (id: string, rect: DOMRect) => void,
	 *   onleave?: (id: string, changed: boolean) => void,
	 *   onstartedit?: () => void,
	 *   matter?: { front: { id: string, title: string, paragraphs: { id: string, text: string, level?: number }[] }[], back: { id: string, title: string, paragraphs: { id: string, text: string, level?: number }[] }[] },
	 *   ondelete?: (req: { id: string, kind: 'paragraph' | 'section', scope?: 'only' | 'tree' }) => void,
	 *   onexpand?: (req: { id: string, kind: 'paragraph' | 'section', from: DOMRect }) => void,
	 *   lock?: import('#lib/monocle/paragraphLocks.svelte.js').ParagraphLocks,
	 *   zoom?: number,
	 *   toc?: boolean,
	 *   jumpToId?: string | null,
	 *   emphasizeFirst?: boolean,
	 *   comments?: import('#lib/utilities/comments.js').AnchoredComment[],
	 *   oncomment?: (id: string) => void,
	 *   commentsLeft?: boolean,
	 *   onflipcomments?: () => void,
	 *   picked?: Set<string>,
	 *   onpick?: (id: string, e: MouseEvent) => void,
	 *   compact?: boolean,
	 *   split?: import('#lib/utilities/splitCursor.svelte.js').SplitCursor,
	 *   onsplit?: (split: { id: string, at: number }) => void
	 * }}
	 *
	 * With `compact`, the text gets nearly the whole width, for a narrow pane (the map's preview): rows have almost no padding on their left, the page's side margins are narrow, the regional minimap's viewfinder has a full border, and each paragraph's number is a big watermark behind it (in the minimap they show only under the viewfinder) (as tall as the average paragraph, clipped by its row) instead of a column.
	 *
	 * With `comments` (commenting mode), they flow down a column beside the text, each level with what it is about;
	 * the column is to the right of the text, or to its left with `commentsLeft`, and a button at the foot, between
	 * the two, flips them. A click on a paragraph or header (or Enter on it) goes to `oncomment`.
	 *
	 * With `synopsis` and `toc`, a table of contents to the left of the page lists the text's headers (indented by level; the one in view is marked), each a link to its place.
	 *
	 * With `synopsis`, a far-right column also shows the whole text at once, with
	 * no scrolling, as gray blips whose heights follow each paragraph's real height,
	 * plus a violet marker on the visible part. Each blip is a button: clicking it scrolls
	 * the main area to the top of that blip. The empty space between blips is not clickable.
	 * For hierarchical text (paragraphs with a header `level`), every section at
	 * every header level is a blip. Each header level gets its own lane (a thin
	 * vertical strip, shallowest on the left), and a section's blip spans from its
	 * header to the next header of the same or a higher level, so a ## blip covers
	 * all the ### blips inside it. Text before the first header is a lighter blip.
	 * Each top-level section gets the next Solarized accent colour from the theme
	 * (cycling when they run out); its subsections use progressively darker shades
	 * of that colour. Hovering anywhere in a top-level section's part of the column (its
	 * whole bounding area, not just the blips) shows its title in a tooltip and
	 * shades that area in taupe2; clicking that background (anywhere but on a blip)
	 * scrolls to the beginning of the top-level section. Hovering a blip itself instead shows the tooltip
	 * as the section's name preceded by its ancestors' names, one per line, each level
	 * tabbed in further and led by a turn-right icon.
	 * The overview column's marker takes the colour of the top-level section the
	 * visible text is currently in (taupe2 at 50% opacity when outside any section).
	 *
	 * With `ondelete`, the main text is editable: hovering a paragraph (or a header, which
	 * is a section) outlines it in violet and shows its editor menu in its top right corner (rows keep room for it).
	 * A delete request goes to `ondelete`, which asks for confirmation.
	 *
	 * With `onpick`, a click on a row goes to it with the event, to choose rows (`picked` marks them).
	 *
	 * With `split` (a `SplitCursor`), the paragraph it names is shown as its plain text, with the flashing cursor where the cut would fall.
	 *
	 * With `ontocmove` (writing mode), the table of contents' rows can be dragged (a header drags its whole section), and
	 * sections or paragraphs dragged from the text can be dropped on it: between two rows to land there, on the middle of a row
	 * to go at the end of that section.
	 *
	 * With `onmove`, rows can be dragged: onto the space between rows (a violet line) to move
	 * them there, or onto the first or second half of a row of the same kind to prepend or
	 * append (merge) it. A header row drags its whole section.
	 */
	let { paragraphs, empty = 'No text yet.', synopsis = false, matter = undefined, focusId = null, onfocusitem = undefined, startEditId = null, onstartedit = undefined, ondelete = undefined, onexpand = undefined, onmove = undefined, oninject = undefined, onedit = undefined, onnewitem = undefined, onwrite = undefined, onleave = undefined, markdown = false, zoom = 1, toc = false, jumpToId = null, emphasizeFirst: setOffEnds = true, comments = undefined, oncomment = undefined, commentsLeft = false, onflipcomments = undefined, picked = undefined, onpick = undefined, compact = false, split = undefined, onsplit = undefined, lock = undefined, ontocmove = undefined } = $props();

	/** the comment being pointed at: the rows it is about are marked */
	/** @type {import('#lib/utilities/comments.js').AnchoredComment | null} */
	let pointed = $state.raw(null);
	let marked = $derived(new Set(pointed ? [pointed.anchorId, ...pointed.targetIds] : []));
	/** reading mode (editing passes `ondelete`): the first and last sentences of a paragraph are set larger (unless `emphasizeFirst` is false: the import preview) */
	const reading = $derived(!ondelete && setOffEnds);

	/** reference definitions ("[image1]: url") shared by every paragraph */
	let defs = $derived(markdown ? definitionsOf(paragraphs) : undefined);

	// ---- A long text is drawn in batches, so the browser stays responsive: the first rows at once, then more on each turn of the event loop ----
	const FIRST_ROWS = 150;
	const ROWS_PER_TURN = 300;
	let shown = $state(FIRST_ROWS);
	/** how many paragraphs there were the last time the text changed */
	let seenLength = 0;
	// a text that arrives with many more paragraphs than before starts its drawing over from what is already on the page
	$effect.pre(() => {
		const n = paragraphs.length;
		untrack(() => {
			if (n - seenLength > ROWS_PER_TURN) shown = Math.max(Math.min(seenLength, shown), FIRST_ROWS);
			seenLength = n;
		});
	});
	/** every paragraph is on the page (the overview is measured only then) */
	const settled = $derived(shown >= paragraphs.length);
	const visible = $derived(settled ? paragraphs : paragraphs.slice(0, shown));
	$effect(() => {
		if (shown >= paragraphs.length) return;
		const turn = setTimeout(() => (shown = Math.min(paragraphs.length, shown + ROWS_PER_TURN)), 0);
		return () => clearTimeout(turn);
	});
	let gone = false;
	$effect(() => () => (gone = true));
	/** resolves once the rows up to a paragraph are on the page (they arrive in batches, so it can take a while for one far down); false if it is not in the text any more @param {string} id */
	async function whenDrawn(id) {
		for (;;) {
			const at = paragraphs.findIndex((p) => p.id === id);
			if (at < 0 || gone) return false;
			if (at < shown) {
				await tick(); // the row for it
				return true;
			}
			await new Promise((done) => setTimeout(done, 60));
		}
	}

	/** id of the paragraph being edited in place (double-click), or null */
	/** @type {string | null} */
	let editing = $state(null);
	/** where the caret goes when editing starts: the character nearest the double-click */
	let editCaret = $state(0);
	/** the caret for an edit that waits on writing mode (a double-click while reading): `editCaret` is reset when the edit starts */
	let pendingCaret = 0;

	// Leaving editing mode (the edit props go away) drops any open editor, menu or highlight
	$effect(() => {
		if (!onedit) editing = null;
		if (!ondelete) editHover.clear();
		if (!oninject) {
			gap.clear();
			if (cursor?.type === 'gap') cursor = null; // interstices exist only in editing mode
		}
		if (!onmove) dd.end();
	});

	/** @param {string} id @param {string | null} text */
	function finishEdit(id, text) {
		if (editing === id) editing = null;
		if (text !== null) onedit?.({ id, text });
		onleave?.(id, text !== null);
	}

	// Footnote tooltip: hovering (or focusing) an in-text note mark shows the note's text.
	// It stays open while the pointer is on it, so links inside the note can be clicked.
	/** @type {{ html: string, x: number, y: number, above: boolean } | null} */
	let note = $state(null);
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let noteTimer;
	function closeNote() {
		clearTimeout(noteTimer);
		noteTimer = setTimeout(() => (note = null), 150);
	}
	/** @param {Event} e */
	function noteOver(e) {
		const mark = e.target instanceof Element ? e.target.closest('.footnote-ref') : null;
		if (!(mark instanceof HTMLElement)) return;
		clearTimeout(noteTimer);
		const r = mark.getBoundingClientRect();
		const above = r.bottom + 280 > window.innerHeight;
		note = { html: mark.dataset.note ?? '', x: r.left + r.width / 2, y: above ? r.top : r.bottom, above };
	}
	/** @param {Event} e */
	function noteOut(e) {
		if (e.target instanceof Element && e.target.closest('.footnote-ref')) closeNote();
	}

	let lastX = -1;
	let lastY = -1;
	/**
	 * Whether the pointer itself caused this event. A layout shift under a resting pointer (the
	 * keyboard scrolling, a bubble widening) fires enter and leave events at the old coordinates;
	 * those must not undo a menu the keyboard opened.
	 * @param {PointerEvent} e
	 */
	const pointerMoved = (e) => e.clientX !== lastX || e.clientY !== lastY;
	const editHover = new EditHover();
	/** in editing mode the rows sit 20px apart; the whole space between them is the interstitial zone */
	const GAP_REACH = 12;
	const dd = new DragDrop();
	dd.reach = GAP_REACH;
	dd.gapBar = true; // a drop's line is drawn by the interstice itself
	const gap = new GapHover();

	/**
	 * Hovering a gap between rows (the space or the padding at a row's edge) lights it
	 * magenta and offers the inject menu; anywhere else on a row shows its own edit menu.
	 * @param {PointerEvent} e
	 */
	function hoverMove(e) {
		// a layout shift under a resting pointer fires a pointer move with the same coordinates:
		// not the pointer's doing, so it must not undo a menu the keyboard opened
		if (e.clientX === lastX && e.clientY === lastY) return;
		lastX = e.clientX;
		lastY = e.clientY;
		if (!oninject || dd.dragId || editing) return;
		// the interstices are elements of their own (see `gapEl`), which report the pointer themselves
		if (e.target instanceof Element && e.target.closest('[data-gap]')) return;
		if (ondelete && !editHover.target && e.target instanceof Element) {
			const el = e.target.closest('[data-drop]');
			if (el instanceof HTMLElement) editHover.enter({ id: el.dataset.drop ?? '', kind: el.dataset.kind === 'section' ? 'section' : 'paragraph', el });
		}
	}

	/** @param {DragEvent} e */
	function dragOver(e) {
		if (!onmove) return;
		if (dd.over(e, (id, target, place) => dropAllowed(paragraphs, id, target, place, true))) {
			e.preventDefault();
			if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		}
		// scroll when dragging near the top or bottom of the text
		if (mainEl) {
			const r = mainEl.getBoundingClientRect();
			if (e.clientY < r.top + 40) mainEl.scrollTop -= 12;
			else if (e.clientY > r.bottom - 40) mainEl.scrollTop += 12;
		}
	}

	/** @param {DragEvent} e */
	function drop(e) {
		const d = dd.drop;
		const id = dd.dragId;
		dd.end();
		if (!onmove || !d || !id) return;
		e.preventDefault();
		onmove({ id, targetId: d.id, place: d.place });
	}

	// ---- Keyboard navigation ----
	// The cursor rests on one row or interstice (an interstice is named by the row it sits
	// before). Clicking a row puts the cursor on it; the up and down arrows move it.
	/** @type {import('#lib/utilities/readerNav.js').Stop | null} */
	let cursor = $state(null);
	// ---- Folding: a section's header can fold away everything under it, down to the next header of its own or a higher level ----
	/** the ids of the section headers that are folded */
	const folded = new SvelteSet();
	/** the ids of the paragraphs and headers hidden by a fold above them */
	let hidden = $derived.by(() => {
		const out = new Set();
		let level = 0; // the level of the outermost fold in force (0 = none)
		for (const p of paragraphs) {
			const lv = p.level ?? 0;
			if (level && lv > 0 && lv <= level) level = 0;
			if (level) out.add(p.id);
			else if (lv > 0 && folded.has(p.id)) level = lv;
		}
		return out;
	});
	/** the headers with something under them, which can be folded */
	let foldable = $derived.by(() => {
		const out = new Set();
		paragraphs.forEach((p, i) => {
			const lv = p.level ?? 0;
			const next = paragraphs[i + 1];
			if (lv > 0 && next && ((next.level ?? 0) === 0 || (next.level ?? 0) > lv)) out.add(p.id);
		});
		return out;
	});
	const collapseAll = () => {
		for (const id of foldable) folded.add(id);
		const c = cursor;
		if (c && c.type !== 'gap' && hidden.has(c.id)) cursor = null;
	};
	const expandAll = () => folded.clear();
	/** @param {string} id */
	const toggleFold = (id) => {
		if (!folded.delete(id)) folded.add(id);
	};
	let stops = $derived(linearStops(paragraphs.filter((p) => !hidden.has(p.id)), !!oninject));
	/** the row that is tabbable when the cursor is nowhere */
	let firstId = $derived(paragraphs[0]?.id ?? '');
	/** @param {string} id */
	const isCursor = (id) => (cursor ? cursor.id === id : id === firstId);
	/** whether an interstice shows its line: hovered, under the keyboard cursor, or where a drop would land
	 * @param {string} id the row it is expressed on
	 * @param {'before' | 'after'} place */
	const gapLit = (id, place) =>
		(gap.lit && gap.target?.id === id && gap.target.place === place) ||
		(cursor?.type === 'gap' && cursor.id === id && (cursor.place ?? 'before') === place) ||
		(dd.drop?.id === id && dd.drop.place === place);

	/** the rows of a text column: its interstices sit between them, and are not rows
	 * @param {Element | null | undefined} parent */
	const rowsOf = (parent) => /** @type {HTMLElement[]} */ (Array.from(parent?.children ?? []).filter((n) => !(n instanceof HTMLElement && n.hasAttribute('data-gap'))));

	// ---- Synced with the other views: report the focused row, and open centred on the shared one ----
	$effect(() => {
		const c = cursor;
		if (c && c.type !== 'gap') untrack(() => onfocusitem?.(c.id));
	});
	let revealed = false;
	$effect(() => {
		void paragraphs.length; // the text may arrive after the view
		if (revealed || !mainEl || !mainContent || !focusId) return;
		const id = untrack(() => focusId) ?? '';
		tick().then(async () => {
			if (!(await whenDrawn(id))) return;
			const el = mainContent?.querySelector(`[data-para="${CSS.escape(id)}"]`);
			if (revealed || !(el instanceof HTMLElement)) return;
			revealed = true;
			const para = paragraphs.find((p) => p.id === id);
			cursor = { type: (para?.level ?? 0) > 0 ? 'section' : 'paragraph', id };
			el.scrollIntoView({ block: 'center' });
			el.focus({ preventScroll: true });
		});
	});

	// ---- Jump to: the id of a section header (or of a front or back matter section) the view jumps to when it changes ----
	$effect(() => {
		const id = jumpToId;
		void paragraphs.length;
		if (!id) return;
		tick().then(async () => {
			if (!mainEl || !mainContent) return;
			if (matter?.front.some((m) => m.id === id)) return void mainEl.scrollTo({ top: 0, behavior: 'instant' });
			if (matter?.back.some((m) => m.id === id)) return void mainEl.scrollTo({ top: mainEl.scrollHeight, behavior: 'instant' });
			if (!(await whenDrawn(id))) return;
			const el = mainContent.querySelector(`[data-para="${CSS.escape(id)}"]`);
			if (!(el instanceof HTMLElement)) return;
			const pad = parseFloat(getComputedStyle(mainContent).paddingTop) || 0;
			mainEl.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top - mainEl.getBoundingClientRect().top + mainEl.scrollTop - pad), behavior: 'instant' });
		});
	});

	// ---- A just-injected empty paragraph opens straight into editing, the cursor in its body ----
	$effect(() => {
		const id = startEditId;
		void paragraphs.length;
		if (!id || !onedit) return;
		tick().then(async () => {
			if (!(await whenDrawn(id))) return;
			const el = mainContent?.querySelector(`[data-para="${CSS.escape(id)}"]`);
			if (!(el instanceof HTMLElement)) return;
			editHover.clear();
			gap.clear();
			// a header is edited as markup, so a fresh one's caret goes after its # marks; a paragraph's is where it was clicked
			const para = paragraphs.find((q) => q.id === id);
			editCaret = (para?.level ?? 0) > 0 ? para?.text.length ?? 0 : pendingCaret;
			pendingCaret = 0;
			editing = id;
			el.scrollIntoView({ block: 'center', inline: 'center' });
			onstartedit?.();
		});
	});

	/** Focus the cursor's row; in editing mode show the menu that hovering it would. */
	function focusCursor() {
		const c = cursor;
		const el = c && mainContent?.querySelector(`[data-para="${CSS.escape(c.id)}"]`);
		if (!c || !(el instanceof HTMLElement)) return;
		editHover.clear();
		gap.clear();
		el.focus();
		// focusing may scroll, and a scroll drops the menus: show them once it has settled
		setTimeout(() => {
			if (cursor !== c) return;
			if (c.type === 'gap') {
				if (!oninject) return;
				const r = el.getBoundingClientRect();
				gap.show({ id: c.id, place: c.place ?? 'before', axis: 'y' }, r.left + 24, c.place === 'after' ? r.bottom : r.top);
			} else if (ondelete) {
				editHover.enter({ id: c.id, kind: c.type, el });
			}
		}, 80);
	}

	/** @param {KeyboardEvent} e */
	function onKeydown(e) {
		if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !(e.target instanceof Element)) return;
		if (e.target.closest('[contenteditable]')) return;
		const el = e.target.closest('[data-para]');
		if (!(el instanceof HTMLElement)) return;
		const id = el.dataset.para ?? '';
		const para = paragraphs.find((p) => p.id === id);
		if (!para) return;
		/** @type {import('#lib/utilities/readerNav.js').Stop} */
		const cur =
			cursor?.id === id ? cursor : { type: (para.level ?? 0) > 0 ? 'section' : 'paragraph', id };

		if (e.key === 'Enter') {
			if (cur.type === 'gap') {
				// on an interstice, Enter opens its menu
				e.preventDefault();
				if (oninject) gap.open = true;
			} else if (oncomment && e.target === el) {
				e.preventDefault();
				oncomment(id);
			} else if (onedit && cur.type !== 'gap' && e.target === el) {
				e.preventDefault();
				editCaret = para.text.length;
				editHover.clear();
				gap.clear();
				editing = id;
			}
			return;
		}
		if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
		e.preventDefault(); // the arrows are ours: no scrolling
		const next = moveLinear(stops, cur, e.key === 'ArrowUp' ? -1 : 1);
		if (!next) return;
		cursor = next;
		focusCursor();
	}

	/** An arrow key with nothing focused starts from the topmost row in view (the main text only,
	 * not the load preview).
	 * @param {KeyboardEvent} e */
	function onWindowKeydown(e) {
		if (!synopsis || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.target !== document.body) return;
		if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) || !mainEl || !mainContent) return;
		const el = topmostInView(Array.from(mainContent.querySelectorAll('[data-para]')).filter((n) => n instanceof HTMLElement), mainEl);
		if (!el) return;
		e.preventDefault();
		const para = paragraphs.find((p) => p.id === el.dataset.para);
		cursor = { type: (para?.level ?? 0) > 0 ? 'section' : 'paragraph', id: el.dataset.para ?? '' };
		focusCursor();
	}

	/** leaving the rows for somewhere else drops the menus the cursor opened
	 * @param {FocusEvent} e */
	function onFocusout(e) {
		const to = e.relatedTarget;
		if (to instanceof Element && !to.closest('[role="toolbar"]') && !mainContent?.contains(to)) {
			editHover.clear();
			gap.clear();
		}
	}

	/** @type {HTMLDivElement | undefined} */
	let mainEl = $state(); // scrolling paragraph area
	/** @type {HTMLDivElement | undefined} */
	let mainContent = $state(); // its content wrapper (measured for changes)
	/** @type {HTMLDivElement | undefined} */
	let miniEl = $state(); // scrolling overview column
	/** @type {HTMLDivElement | undefined} */
	let miniContent = $state(); // overview content, at its real (scaled-down) size
	/** @type {HTMLDivElement | undefined} */
	let miniInner = $state(); // full-size copy of the text, scaled down to fit the overview

	let m = $state({ top: 0, sh: 1, ch: 1, mmH: 1, mTop: 0, mH: 0, w: 1, k: 1 });

	// Paragraph boundaries (px) in the main text and in the overview, same count.
	// The overview wraps its tiny text differently, so positions are mapped
	// paragraph by paragraph instead of by one overall ratio.
	/** @type {number[]} */
	let mainB = [0, 1];
	/** @type {number[]} */
	let miniB = [0, 1];

	/**
	 * Piecewise-linear map of `x` from boundary list `from` to boundary list `to`.
	 * @param {number} x
	 * @param {number[]} from
	 * @param {number[]} to
	 */
	function mapPos(x, from, to) {
		const last = from.length - 1;
		if (x <= from[0]) return to[0];
		if (x >= from[last]) return to[last];
		let i = 0;
		while (i + 1 < last && from[i + 1] <= x) i++;
		const span = from[i + 1] - from[i];
		return to[i] + (span > 0 ? (x - from[i]) / span : 0) * (to[i + 1] - to[i]);
	}
	/**
	 * Blip positions/heights as % of the whole text. `title`, `bandTop` and `bandH`
	 * describe the top-level section the blip belongs to (for the hover tooltip/band).
	 * `y` is the blip's top in px within the text (where a click scrolls to) and
	 * `label` names it for assistive tech.
	 * @type {{ top: number, h: number, lane: number, minor: boolean, color: string | null,
	 *          title: string | null, bandTop: number, bandH: number, bandY: number, y: number, label: string, path: string[] }[]}
	 */
	let blips = $state([]);
	let laneCount = $state(1);
	/** colour of the top-level section at the middle of the view (null = default taupe2) */
	let markerColor = $state(null);
	/**
	 * The top-level section areas of the column (one per top-level section). They
	 * tile the column without gaps: each runs from its section's start to the next
	 * section's start (the last one to the bottom).
	 */
	let regions = $derived.by(() => {
		/** @type {Map<number, { title: string, top: number, h: number, y: number }>} */
		const seen = new Map();
		for (const b of blips) {
			if (b.title && !seen.has(b.bandTop)) seen.set(b.bandTop, { title: b.title, top: b.bandTop, h: b.bandH, y: b.bandY });
		}
		const list = [...seen.values()].sort((a, b) => a.top - b.top);
		return list.map((r, i) => ({ ...r, h: (list[i + 1]?.top ?? 100) - r.top }));
	});
	/** the header level where the colour coding starts: the top level, or the one below it when the text has just the one chapter (its colour would tell nothing) */
	const tintLevel = $derived.by(() => {
		const tops = paragraphs.map((p) => p.level ?? 0).filter((lv) => lv > 0);
		const present = [...new Set(tops)].sort((x, y) => x - y);
		return present.length > 1 && tops.filter((lv) => lv === present[0]).length === 1 ? present[1] : (present[0] ?? 0);
	});
	/** a header level's shade depth, counted from where the colour coding starts (negative above it)
	 * @param {number} lv @param {number[]} present */
	const shadeOf = (lv, present) => present.indexOf(lv) - present.indexOf(tintLevel);
	/** the deepest shade depth there is, so the darkest level is the same shade however many levels are present
	 * @param {number[]} present */
	const shadeMax = (present) => Math.max(present.length - 1 - present.indexOf(tintLevel), 0);
	/** the header the reader is under (table of contents) */
	/** @type {string | null} */
	let tocHere = $state(null);
	/** the headers, for the table of contents */
	let headers = $derived.by(() => {
		if (!toc) return [];
		// the dot's colour is the minimap's: the top-level section's hue, darker for each level down
		const heads = paragraphs.filter((p) => (p.level ?? 0) > 0);
		const present = [...new Set(heads.map((p) => p.level ?? 1))].sort((x, y) => x - y);
		let chapter = -1;
		return heads.map((p) => {
			const level = p.level ?? 1;
			if (level === tintLevel) chapter++;
			return { id: p.id, level, color: level < tintLevel ? 'var(--color-taupe4)' : sectionColor(Math.max(chapter, 0), shadeOf(level, present), shadeMax(present)), title: p.text.replace(/^#{1,6}\s+/, '').replace(/[*_`]/g, '') };
		});
	});
	/** the table of contents drawn as the tree view's indented tree: one row a header, each hung from the nearest header above it
	 * of a higher level by an elbow, a dot (the minimap's colour) at the end of each. A row is `TOC_ROW` px high; the tree starts `TOC_PAD` px in. */
	const TOC_ROW = 22;
	const TOC_PAD = 14;
	const tocRows = $derived.by(() => {
		/** @type {number[]} the rows still open above: the row index of each ancestor */
		const stack = [];
		return headers.map((h, i) => {
			while (stack.length && headers[stack[stack.length - 1]].level >= h.level) stack.pop();
			const parent = stack.length ? stack[stack.length - 1] : -1;
			const depth = stack.length;
			stack.push(i);
			return { ...h, parent, depth };
		});
	});
	// The table of contents' width (px), dragged with the mouse (or arrow keys on the handle); not remembered
	const TOC_MIN = 120;
	const TOC_MAX = 640;
	const TOC_WIDTH_KEY = 'exegeezer.tocWidth';
	const clampToc = (/** @type {number} */ w) => Math.min(TOC_MAX, Math.max(TOC_MIN, w));
	let tocWidth = $state(typeof localStorage === 'undefined' ? 288 : clampToc(Number(localStorage.getItem(TOC_WIDTH_KEY)) || 288));
	let tocDragging = $state(false);
	let tocDragFrom = { x: 0, w: 0 };
	const saveTocWidth = () => localStorage.setItem(TOC_WIDTH_KEY, String(tocWidth));
	function tocDragStart(/** @type {PointerEvent} */ e) {
		tocDragging = true;
		tocDragFrom = { x: e.clientX, w: tocWidth };
		/** @type {HTMLElement} */ (e.currentTarget).setPointerCapture(e.pointerId);
	}
	function tocDragMove(/** @type {PointerEvent} */ e) {
		if (tocDragging) tocWidth = clampToc(tocDragFrom.w + e.clientX - tocDragFrom.x);
	}
	function tocDragEnd() {
		if (!tocDragging) return;
		tocDragging = false;
		saveTocWidth();
	}
	function tocDragKey(/** @type {KeyboardEvent} */ e) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		tocWidth = clampToc(tocWidth + (e.key === 'ArrowRight' ? 16 : -16));
		saveTocWidth();
	}
	// The regional minimap's width (px), dragged by its left edge (or arrow keys on the handle); not remembered
	const MINI_MIN = 48;
	const MINI_MAX = 480;
	const MINI_DEFAULT = 96;
	const clampMini = (/** @type {number} */ w) => Math.min(MINI_MAX, Math.max(MINI_MIN, w));
	let miniWidth = $state(MINI_DEFAULT); // every text and every page load starts at the default (96px, the old fixed `w-24`)
	let miniResizing = $state(false);
	let miniResizeFrom = { x: 0, w: 0 };
	function miniResizeStart(/** @type {PointerEvent} */ e) {
		miniResizing = true;
		miniResizeFrom = { x: e.clientX, w: miniWidth };
		/** @type {HTMLElement} */ (e.currentTarget).setPointerCapture(e.pointerId);
	}
	function miniResizeMove(/** @type {PointerEvent} */ e) {
		if (miniResizing) miniWidth = clampMini(miniResizeFrom.w - (e.clientX - miniResizeFrom.x));
	}
	function miniResizeEnd() {
		if (!miniResizing) return;
		miniResizing = false;
	}
	function miniResizeKey(/** @type {KeyboardEvent} */ e) {
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		miniWidth = clampMini(miniWidth + (e.key === 'ArrowLeft' ? 16 : -16));
	}
	const tocX = (/** @type {number} */ depth) => TOC_PAD + depth * TOC_ROW;
	const tocY = (/** @type {number} */ row) => row * TOC_ROW + TOC_ROW / 2;
	/** the elbows, one path a header with a parent: down from the parent's dot, then across to its own */
	const tocLinks = $derived(tocRows.flatMap((r, i) => (r.parent < 0 ? [] : [`M${tocX(tocRows[r.parent].depth)},${tocY(r.parent)}V${tocY(i)}h${TOC_ROW}`])));
	// ---- Rearranging by the table of contents (writing mode) ----
	/** @type {HTMLElement | null} */
	let tocUl = $state(null);
	/** @type {{ at: { before?: string, after?: string }, parentLevel: number } | null} where a drop would put the dragged item */
	let tocLanding = null;
	/** @param {DragEvent} e */
	function tocOver(e) {
		const id = dd.dragId;
		if (!ontocmove || !id || !tocUl || !tocRows.length) return;
		const pos = (e.clientY - tocUl.getBoundingClientRect().top) / TOC_ROW;
		const last = tocRows.length - 1;
		const i = Math.min(Math.max(Math.floor(pos), 0), last);
		const f = pos >= tocRows.length ? 1 : Math.max(pos - i, 0);
		/** @type {{ drop: { id: string, place: 'before' | 'after' | 'merge-after' }, at: { before?: string, after?: string }, parentLevel: number }} */
		let t;
		if (f < 0.3 || (f > 0.7 && i < last)) {
			const row = tocRows[f < 0.3 ? i : i + 1];
			t = { drop: { id: row.id, place: 'before' }, at: { before: row.id }, parentLevel: row.level - 1 };
		} else if (f > 0.7) t = { drop: { id: tocRows[last].id, place: 'after' }, at: { after: tocRows[last].id }, parentLevel: tocRows[last].level - 1 };
		else t = { drop: { id: tocRows[i].id, place: 'merge-after' }, at: { after: tocRows[i].id }, parentLevel: tocRows[i].level };
		dd.x = e.clientX;
		dd.y = e.clientY;
		if (moveToGap(paragraphs, [id], t.at, t.parentLevel) === paragraphs) {
			tocLanding = null;
			dd.drop = null;
			return;
		}
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
		tocLanding = t;
		if (dd.drop?.id !== t.drop.id || dd.drop?.place !== t.drop.place) dd.drop = t.drop;
		if (tocNav) {
			const r = tocNav.getBoundingClientRect();
			if (e.clientY < r.top + 30) tocNav.scrollTop -= 10;
			else if (e.clientY > r.bottom - 30) tocNav.scrollTop += 10;
		}
	}
	/** @param {DragEvent} e */
	function tocDrop(e) {
		const id = dd.dragId;
		const t = tocLanding;
		dd.end();
		tocLanding = null;
		if (!ontocmove || !id || !t) return;
		e.preventDefault();
		ontocmove({ id, ...t.at, parentLevel: t.parentLevel });
	}
	/** a row's highlight while something is dragged over the contents @param {string} id */
	const tocClasses = (id) => (dd.drop?.id !== id || !ontocmove ? '' : dd.drop.place === 'merge-after' ? 'bg-accent/10 outline-2 outline-accent' : gapLineClass(dd.drop.place === 'before' ? 'before' : 'after', 'y'));
	/** @type {HTMLElement | null} */
	let tocNav = $state(null);

	/** Scroll to a header, opening any fold that hides it. @param {string} id */
	async function goToHeader(id) {
		const at = paragraphs.findIndex((p) => p.id === id);
		if (at < 0) return;
		let lv = paragraphs[at].level ?? 0;
		for (let i = at - 1; i >= 0 && lv > 1; i--) {
			const l = paragraphs[i].level ?? 0;
			if (l > 0 && l < lv) { folded.delete(paragraphs[i].id); lv = l; }
		}
		if (!(await whenDrawn(id)) || !mainEl || !mainContent) return;
		const el = mainContent.querySelector(`[data-para="${CSS.escape(id)}"]`);
		if (!(el instanceof HTMLElement)) return;
		const pad = parseFloat(getComputedStyle(mainContent).paddingTop) || 0;
		mainEl.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top - mainEl.getBoundingClientRect().top + mainEl.scrollTop - pad) });
		cursor = { type: 'section', id };
		el.focus({ preventScroll: true });
	}
	/** the section area currently hovered (null when none) */
	let hover = $state(null);
	/** the blip currently under the pointer (null when none) */
	let hoverBlip = $state(null);
	let tipY = $state(0); // tooltip height inside the synopsis column (px)
	/** tooltip lines: a hovered blip's section and its ancestors, else the hovered area's top-level title */
	let tipLines = $derived(hoverBlip ? hoverBlip.path : hover ? [hover.title] : []);

	/**
	 * Colour of the top-level section that contains the point `y` (px from the top
	 * of the text), or null when the text has no headers or `y` is above the first
	 * top-level header.
	 * @param {number} y
	 * @returns {string | null}
	 */
	function sectionColorAt(y) {
		const rows = /** @type {HTMLElement[]} */ (rowsOf(mainContent));
		if (rows.length === 0 || rows.length !== paragraphs.length) return null;

		const topLevel = tintLevel;
		if (!topLevel) return null;

		// last paragraph starting at or above y
		let at = 0;
		while (at + 1 < rows.length && rows[at + 1].offsetTop <= y) at++;

		let topIndex = -1;
		for (let k = 0; k <= at; k++) if ((paragraphs[k].level ?? 0) === topLevel) topIndex++;
		return topIndex < 0 ? null : sectionColor(topIndex, 0);
	}

	// Space around the text (of the pane's width): above/below the scrolling area, and left/right inside it
	const PAGE_PAD_Y = '5cqw'; // above and below the scrolling text, always visible
	// The linear view's own reading defaults, from the readability research in research/readability: type a little over 16px, line spacing
	// 1.4 (tight spacing slows reading; Butterick 1.2-1.45), and lines of at most about 72ch (roughly 75 characters; 45-80 reads best).
	// The appearance menu's settings multiply or replace these, and can go well beyond them.
	const TEXT_SIZE = 1.125; // em, of the pane's text size
	const TEXT_LINE = 1.4;
	const PAGE_PAD_X = 'max(6%, calc((100% - 72ch) / 2))'; // left and right, inside the text (the page's side margins)
	// beside a comment column the text keeps three fifths of the page, with narrower side margins
	/** `compact`: the average height of a paragraph's row (px), which sets how big the number watermarks are */
	let avgH = $state(0);
	$effect(() => {
		if (!compact || !mainContent) return;
		void paragraphs;
		void zoom;
		const content = mainContent;
		const measure = () => {
			const rows = Array.from(content.querySelectorAll('[data-para]')).filter((r) => r instanceof HTMLElement && r.offsetHeight > 0);
			if (rows.length) avgH = Math.round(rows.reduce((sum, r) => sum + /** @type {HTMLElement} */ (r).offsetHeight, 0) / rows.length);
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(content);
		return () => ro.disconnect();
	});
	// `compact`: the minimap hides the watermarks except where the viewfinder is on them (an x-ray of the numbers)
	$effect(() => {
		if (!compact || !miniInner) return;
		void [m, avgH, paragraphs];
		const inner = miniInner;
		const top = m.mTop;
		const bottom = m.mTop + m.mH;
		for (const mark of inner.querySelectorAll('[data-wm-mini]')) {
			const row = mark.parentElement;
			if (!(mark instanceof HTMLElement) || !row) continue;
			const rowTop = row.offsetTop * m.k;
			const rowH = row.offsetHeight * m.k;
			const a = Math.max(top, rowTop) - rowTop;
			const b = Math.min(bottom, rowTop + rowH) - rowTop;
			mark.style.clipPath = b > a ? `inset(${a / m.k}px 0 ${(rowH - b) / m.k}px 0)` : 'inset(100%)';
		}
	});
	let padX = $derived(compact ? '1%' : comments ? '3%' : PAGE_PAD_X);
	const PAGE_MARGIN_TOP = '7.33cqw'; // the page's top margin, relative to the pane's width
	const PAGE_MARGIN_BOTTOM = '11cqw'; // its bottom margin: about the same as its sides
	const PAGE_PAD_TOP = '4px'; // above and below the first and last rows, so their focus outline is not clipped

	// Synopsis column geometry (px): blip width, gap between lanes, side padding
	const LANE_W = 8;
	const LANE_GAP = 5;
	// Vertical gap between neighbouring blips in a lane (px, taken off each blip's height)
	const BLIP_GAP = 3;
	const PAD = 4;
	let draggingMini = false;
	/** @type {HTMLDivElement | undefined} */
	let synEl = $state(); // synopsis column (whole text, no scrolling)

	function update() {
		if (!mainEl || !miniEl || !miniContent || !miniInner || !settled) return;
		// Read from the DOM into locals (never read `m` here: this runs inside an
		// $effect, and reading state it also writes causes an infinite loop)
		const top = mainEl.scrollTop;
		const sh = Math.max(mainEl.scrollHeight, 1);
		const ch = mainEl.clientHeight;
		// the text's rows start below any front matter in the same scrolling area
		const lead = mainContent ? mainContent.getBoundingClientRect().top - mainEl.getBoundingClientRect().top + top : 0;
		// The overview lays the text out at the main text's own width (same fonts,
		// same line breaks) and is then scaled down by k to fit the narrow column.
		// Widening the column does not enlarge the text: the scale stays what it is at the default
		// width (measured against the main text's width as it would be then), and the extra width
		// lets the overview's lines run longer, so more of the text shows at once.
		const baseW = Math.max((mainContent?.offsetWidth ?? 1) + miniWidth - MINI_DEFAULT, 1);
		const k = MINI_DEFAULT / baseW;
		const w = miniEl.clientWidth / k;
		const mmH = Math.max(miniInner.offsetHeight * k, 1);

		// Boundaries: each paragraph's top (the first starts at 0), then the very end
		const rowEls = /** @type {HTMLElement[]} */ (rowsOf(mainContent));
		const miniEls = /** @type {HTMLElement[]} */ (rowsOf(miniInner));
		if (rowEls.length === miniEls.length && rowEls.length > 0) {
			mainB = [0, ...rowEls.slice(1).map((r) => r.offsetTop + lead), sh];
			miniB = [0, ...miniEls.slice(1).map((r) => r.offsetTop * k), mmH];
		} else {
			mainB = [0, sh];
			miniB = [0, mmH];
		}
		const mTop = mapPos(top, mainB, miniB);
		const mBottom = mapPos(top + ch, mainB, miniB);
		m = { top, sh, ch, mmH, mTop, mH: mBottom - mTop, w, k };
		markerColor = sectionColorAt(top + ch / 2 - lead);
		// the header the reader is under: the last one that starts within the top quarter of the view
		if (toc) {
			const rows = /** @type {HTMLElement[]} */ (rowsOf(mainContent));
			let found = null;
			if (rows.length === paragraphs.length) for (let i = 0; i < rows.length; i++) if ((paragraphs[i].level ?? 0) > 0 && !rows[i].classList.contains('h-0') && rows[i].offsetTop + lead <= top + ch / 4) found = paragraphs[i].id;
			tocHere = found;
		}

		// Synoptic blips: one per paragraph row, sized by its real rendered height
		if (synopsis) {
			const total = sh; // blips are measured against the whole scrolling area, as the viewport marker is
			const rows = /** @type {HTMLElement[]} */ (rowsOf(mainContent));
			const levels = paragraphs.map((p) => p.level ?? 0);
			const deepest = Math.max(0, ...levels);

			if (deepest > 0 && rows.length === levels.length) {
				// Hierarchical text: one lane per header level present (shallowest first).
				const present = [...new Set(levels.filter((lv) => lv > 0))].sort((x, y) => x - y);
				const laneOf = new Map(present.map((lv, i) => [lv, i]));
				/** @type {typeof blips} */
				const next = [];

				// Text before the first header (lighter blip in the first lane)
				const firstHeader = levels.findIndex((lv) => lv > 0);
				if (firstHeader > 0) {
					const top = (lead + rows[0].offsetTop);
					const bottom = (lead + rows[firstHeader - 1].offsetTop) + rows[firstHeader - 1].offsetHeight;
					next.push({ top: (top / total) * 100, h: ((bottom - top) / total) * 100, lane: 0, minor: true, color: null, title: null, bandTop: 0, bandH: 0, bandY: 0, y: top, label: 'Text before the first section', path: ['Text before the first section'] });
				}

				// A section runs from its header to the next header of the same or higher level
				const topLevel = present[0];
				let topIndex = -1; // which top-level section we are inside
				let tintIndex = -1; // which section at the colour coding's level we are inside
				/** @type {{ title: string, top: number, h: number, y: number } | null} */
				let currentTop = null; // that top-level section's title and extent (%)
				/** @type {{ level: number, title: string }[]} the section and its ancestors, outermost first */
				const trail = [];
				levels.forEach((lv, i) => {
					if (lv === 0) return;
					if (lv === topLevel) topIndex++;
					if (lv === tintLevel) tintIndex++;
					while (trail.length && trail[trail.length - 1].level >= lv) trail.pop();
					trail.push({ level: lv, title: paragraphs[i].text.replace(/^#{1,6}\s+/, '') });
					let end = i + 1;
					while (end < levels.length && (levels[end] === 0 || levels[end] > lv)) end++;
					const top = (lead + rows[i].offsetTop);
					const bottom = (lead + rows[end - 1].offsetTop) + rows[end - 1].offsetHeight;
					const topPct = (top / total) * 100;
					const hPct = ((bottom - top) / total) * 100;
					const title = paragraphs[i].text.replace(/^#{1,6}\s+/, '');
					if (lv === topLevel) currentTop = { title, top: topPct, h: hPct, y: top };
					// headers above the first top-level header have no top-level parent: use themselves
					const band = currentTop ?? { title, top: topPct, h: hPct, y: top };
					next.push({
						top: topPct,
						h: hPct,
						lane: laneOf.get(lv) ?? 0,
						minor: false,
						color: lv < tintLevel ? null : sectionColor(Math.max(tintIndex, 0), shadeOf(lv, present), shadeMax(present)),
						title: band.title,
						bandTop: band.top,
						bandH: band.h,
						bandY: band.y,
						y: top,
						label: title,
						path: trail.map((t) => t.title)
					});
				});
				blips = next;
				laneCount = present.length;
			} else {
				// Flat text: one blip per paragraph, sized by its real rendered height
				blips = rows.map((row, i) => ({
					top: ((lead + row.offsetTop) / total) * 100,
					h: (row.offsetHeight / total) * 100,
					lane: 0,
					minor: false,
					color: null,
					title: null,
					bandTop: 0,
					bandH: 0,
					bandY: 0,
					y: (lead + row.offsetTop),
					label: `Paragraph ${i + 1}`,
					path: [`Paragraph ${i + 1}`]
				}));
				laneCount = 1;
			}
		}

		// Keep the viewport marker centred in the overview (the browser clamps
		// scrollTop at the top and bottom, where centring isn't possible)
		const markerCentre = mTop + (mBottom - mTop) / 2;
		miniEl.scrollTop = markerCentre - miniEl.clientHeight / 2;
	}

	// Re-measure whenever sizes change (new text, window or pane resize)
	$effect(() => {
		if (!mainEl || !mainContent || !miniContent || !miniInner || !settled) return;
		const ro = new ResizeObserver(update);
		ro.observe(mainEl);
		ro.observe(mainContent);
		if (miniInner) ro.observe(miniInner);
		if (miniEl) ro.observe(miniEl);
		update();
		return () => ro.disconnect();
	});

	/** Scroll the main area so the clicked/dragged point in the overview is centred */
	/** @param {PointerEvent} e */
	function jumpTo(e) {
		if (!mainEl || !miniContent) return;
		const y = e.clientY - miniContent.getBoundingClientRect().top;
		mainEl.scrollTop = mapPos(y, miniB, mainB) - m.ch / 2;
	}

	/** @param {PointerEvent & { currentTarget: HTMLElement }} e */
	function miniDown(e) {
		draggingMini = true;
		e.currentTarget.setPointerCapture(e.pointerId);
		jumpTo(e);
	}

	/** @param {PointerEvent} e */
	function miniMove(e) {
		if (draggingMini) jumpTo(e);
	}

	/** Scroll the main area so the top of a blip is at the top of the view */
	/** @param {number} y the blip's top in px within the text */
	function goToBlip(y) {
		if (!mainEl) return;
		// keep the text's top padding above the paragraph
		const pad = mainContent ? parseFloat(getComputedStyle(mainContent).paddingTop) : 0;
		mainEl.scrollTop = Math.max(0, y - pad);
		// the row at that point becomes the focused one (and so the one the other views centre on)
		const base = mainEl.getBoundingClientRect().top - mainEl.scrollTop;
		const row = /** @type {HTMLElement[]} */ (rowsOf(mainContent)).find((r) => Math.abs(r.getBoundingClientRect().top - base - y) < 2);
		const id = row?.dataset.para;
		if (row && id) {
			const para = paragraphs.find((p) => p.id === id);
			cursor = { type: (para?.level ?? 0) > 0 ? 'section' : 'paragraph', id };
			row.focus({ preventScroll: true });
		}
	}

	/**
	 * Start editing a paragraph with the caret where the pointer is. A header shows rendered, without its # marks:
	 * the editor shows the markup, so its caret goes to the end. Reading mode has no editor: it asks the page for
	 * writing mode, which then opens this paragraph for editing.
	 * @param {MouseEvent & { currentTarget: EventTarget | null }} e
	 * @param {{ id: string, text: string, level?: number }} para
	 */
	function startEdit(e, para) {
		const caret = (para.level ?? 0) > 0 ? para.text.length : caretOffsetAt(/** @type {HTMLElement} */ (e.currentTarget), e.clientX, e.clientY, para.text);
		if (!onedit) {
			pendingCaret = caret;
			return onwrite?.(para.id);
		}
		editCaret = caret;
		editHover.clear();
		gap.clear();
		editing = para.id;
	}

	/** @param {PointerEvent} e */
	function synMove(e) {
		trackTip(e);
	}

	/** Keep the tooltip level with the pointer (clamped so it stays inside the column) */
	/** @param {PointerEvent} e */
	function trackTip(e) {
		if (!synEl) return;
		const r = synEl.getBoundingClientRect();
		tipY = e.clientY - r.top; // clamped where it is drawn, since its height depends on its line count
	}
</script>

<!-- `compact`: a paragraph's number as a big watermark behind it, its digits as tall as the average paragraph; the row clips what does not fit. In the minimap it is centred across its paragraph's row. -->
{#snippet watermark(/** @type {number} */ n, /** @type {boolean} */ mini = false)}
	<span aria-hidden="true" data-wm-mini={mini ? '' : undefined} class="pointer-events-none absolute inset-y-0 -z-10 flex items-center font-bold {mini ? 'inset-x-0 justify-center' : 'left-1'} leading-none whitespace-nowrap {mini ? 'text-accent/45' : 'text-taupe3/[37%]'} select-none" style="font-size: {avgH / 0.72}px{mini ? '; clip-path: inset(100%)' : ''}">{n}</span>
{/snippet}

<!-- An interstice: the space between two rows (or before the first, after the last) is an element of its own. It is where hovering
     offers the inject menu and where a drop lands, it draws its own straight line, and it is the spacing between the rows. -->
{#snippet gapEl(/** @type {string} */ id, /** @type {'before' | 'after'} */ place)}
	<div
		data-gap
		role="presentation"
		onpointerenter={(e) => {
			if (!oninject || dd.dragId || editing || !pointerMoved(e)) return;
			editHover.clear();
			// the menu is tethered to the line: it slides along it with the pointer
			gap.set({ id, place, axis: 'y', at: gap.tether(e.currentTarget, e, 'y') }, e);
		}}
		onpointermove={(e) => {
			if (gap.target?.id !== id || gap.target.place !== place) return;
			const { x, y } = gap.tether(e.currentTarget, e, 'y');
			gap.x = x;
			gap.y = y;
		}}
		onpointerleave={(e) => oninject && pointerMoved(e) && gap.leave()}
		class="relative h-5 {place === 'before' && hidden.has(id) ? 'hidden' : ''}"
	>
		{#if gapLit(id, place)}
			<div class="pointer-events-none absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-taupe3"></div>
		{/if}
	</div>
{/snippet}

{#snippet body(/** @type {{ id: string, text: string, level?: number }} */ para, /** @type {string} */ scope)}
	{@const pt = (para.level ?? 0) === 0 ? 'para-text' : ''}
	{@const ms = (para.level ?? 0) === 0 ? 'margin-inline: var(--ta-mxp, 0%)' : undefined}
	{#if !para.text}
		<p style={ms} class="flex-1 whitespace-pre-wrap {pt}"><span class="italic text-grey3">empty paragraph</span></p>
	{:else if markdown && isDefinition(para.text)}
		<!-- a reference or footnote definition: shown as plain text; its content appears where it is used -->
		<p class="flex-1 whitespace-pre-wrap text-xs text-grey3">{para.text}</p>
	{:else if markdown}
		<div style={ms} class="md ends-aligned min-w-0 flex-1 {pt}">{@html reading ? emphasizeFirst(renderMarkdown(para.text, defs, scope + para.id), true) : renderMarkdown(para.text, defs, scope + para.id)}</div>
	{:else}
		<p style={ms} class="ends-aligned flex-1 whitespace-pre-wrap {pt}">{#if reading}{@html plainFirst(para.text, true)}{:else}{para.text}{/if}</p>
	{/if}
{/snippet}

<svelte:window onkeydown={onWindowKeydown} />

{#if note}
	<!-- Footnote tooltip: taupe1 with taupe5 text, under (or over) the note mark -->
	<div
		role="tooltip"
		onpointerenter={() => clearTimeout(noteTimer)}
		onpointerleave={closeNote}
		class="md fixed z-40 w-max max-w-sm rounded-2xl border border-taupe3 bg-taupe1 text-sm text-taupe5 shadow-lg"
		style="padding: 2rem; left: clamp(8px, calc({note.x}px - 12rem), calc(100vw - 24.5rem)); {note.above ? `bottom: ${window.innerHeight - note.y + 4}px` : `top: ${note.y + 4}px`}"
	>
		{@html note.html}
	</div>
{/if}

{#if ondelete}<EditMenu hover={editHover} {ondelete} {onexpand} {split} {onsplit} {lock} textOf={(id) => paragraphs.find((p) => p.id === id)?.text ?? ''} />{/if}
<DropTip {dd} />
{#if oninject}<GapMenu {gap} {oninject} />{/if}

<div class="relative flex h-full min-h-0" style="--z: {zoom}">
	{#if !settled}
		<p role="status" class="pointer-events-none absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-taupe3 bg-taupe1 px-3 py-1 text-xs text-taupe4 shadow-md">Drawing the text… {shown.toLocaleString()} of {paragraphs.length.toLocaleString()} paragraphs</p>
	{/if}
	{#if synopsis && toc && headers.length > 0}
		<!-- Table of contents: the headers, to the left of the page, mirroring the minimaps on its right -->
		<nav bind:this={tocNav} aria-label="Table of contents" ondragover={ontocmove ? tocOver : undefined} ondrop={ontocmove ? tocDrop : undefined} ondragleave={(e) => { if (!e.currentTarget.contains(/** @type {Node | null} */ (e.relatedTarget))) { dd.drop = null; tocLanding = null; } }} class="shrink-0 overflow-x-hidden overflow-y-auto border-r border-taupe2 bg-taupe1 py-3 text-sm text-taupe5" style="width: {tocWidth}px">
			<ul bind:this={tocUl} class="relative" style="height: {tocRows.length * TOC_ROW}px">
				{#each tocRows as h, i (h.id)}
					<li
						class="absolute inset-x-0 {dd.dragId === h.id ? 'opacity-40' : ''} {tocClasses(h.id)}"
						style="top: {i * TOC_ROW}px; height: {TOC_ROW}px"
						draggable={ontocmove ? 'true' : undefined}
						ondragstart={ontocmove ? (e) => dd.start(h.id, 'section', e) : undefined}
						ondragend={ontocmove ? () => dd.end() : undefined}
					>
						<button type="button" onclick={() => goToHeader(h.id)} use:tip={h.title} data-tip-place="below" aria-current={tocHere === h.id ? 'location' : undefined} class="block h-full w-full cursor-pointer truncate pr-3 text-left hover:bg-taupe2 {tocHere === h.id ? 'bg-taupe2 font-semibold text-dark' : ''}" style="padding-left: {tocX(h.depth) + 10}px">{h.title || 'Untitled'}</button>
					</li>
				{/each}
				<!-- the indented tree's elbows and dots (the same drawing as the tree view's), over the rows so a hovered row doesn't cover them -->
				<svg aria-hidden="true" class="pointer-events-none absolute inset-0 h-full w-full overflow-visible" fill="none" stroke="var(--color-taupe4)">
					{#each tocLinks as d (d)}<path {d} />{/each}
					{#each tocRows as h, i (h.id)}<circle cx={tocX(h.depth)} cy={tocY(i)} r="4" fill={h.color} stroke="none" />{/each}
				</svg>
			</ul>
		</nav>
		<div
			role="separator"
			aria-orientation="vertical"
			aria-label="Resize the table of contents"
			aria-valuenow={tocWidth}
			aria-valuemin={TOC_MIN}
			aria-valuemax={TOC_MAX}
			tabindex="0"
			onpointerdown={tocDragStart}
			onpointermove={tocDragMove}
			onpointerup={tocDragEnd}
			onpointercancel={tocDragEnd}
			onkeydown={tocDragKey}
			class="w-1 shrink-0 cursor-col-resize touch-none transition-colors hover:bg-accent {tocDragging ? 'bg-accent' : 'bg-taupe2'}"
		></div>
	{/if}
	<!-- Main paragraph area (scrolls independently) -->
	<!-- The text frame: a buffer of space above and below the scrolling text (cqw = the frame's width) -->
	<div class="flex min-h-0 min-w-0 flex-1 flex-col [container-type:inline-size]">
	<div class="min-h-0 flex-1" style="padding: {PAGE_PAD_Y} {compact ? '1cqw' : '3cqw'}">
	<div class="relative h-full">
	<!-- the page: a sheet of paper (same taupe1) lifted off the background by a border and a small shadow -->
	<div bind:this={mainEl} onscroll={update} class="h-full overflow-x-hidden overflow-y-auto rounded-sm border border-taupe3 bg-taupe1 shadow-md" style="padding-top: {PAGE_MARGIN_TOP}; padding-bottom: {PAGE_MARGIN_BOTTOM}">
		<!-- front matter scrolls away with the text (it is not one of its rows) -->
		{#if matter}<MatterBar sections={matter.front} label="Front matter" edge="top" {markdown} />{/if}
		<!-- the text, and in commenting mode the comment column beside it, scroll together -->
		<div class={comments ? `flex items-start ${commentsLeft ? 'flex-row-reverse' : ''}` : ''}>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				bind:this={mainContent}
				onpointermove={hoverMove}
				onpointerover={noteOver}
				onpointerout={noteOut}
				onfocusin={noteOver}
				onfocusout={(e) => {
					noteOut(e);
					onFocusout(e);
				}}
				onkeydown={onKeydown}
				onpointerleave={(e) => pointerMoved(e) && gap.leave()}
				ondragover={dragOver}
				ondrop={drop}
				ondragleave={(e) => {
					if (!e.currentTarget.contains(/** @type {Node | null} */ (e.relatedTarget))) dd.drop = null;
				}}
				class="relative {comments ? 'w-3/5 min-w-0' : ''}"
				style="padding: {PAGE_PAD_TOP} {padX}; font-size: {zoom * TEXT_SIZE}em; line-height: {TEXT_LINE}"
			>
			{#each visible as para (para.id)}
				{#if oninject}{@render gapEl(para.id, 'before')}{/if}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					data-para={para.id}
					inert={hidden.has(para.id) || undefined}
					tabindex={isCursor(para.id) ? 0 : -1}
					onfocus={() => {
						if (cursor?.id !== para.id) cursor = { type: (para.level ?? 0) > 0 ? 'section' : 'paragraph', id: para.id };
					}}
					onclick={(e) => {
						cursor = { type: (para.level ?? 0) > 0 ? 'section' : 'paragraph', id: para.id };
						// choosing where to split: a click in the paragraph puts the cursor there
						if (split?.is(para.id)) return void split.click(e);
						// commenting mode: a single click comments
						if (oncomment) return void (isCommentClick(e) && oncomment(para.id));
						// the map's preview: a click chooses (with cmd, ctrl or shift, several)
						if (onpick) return void (isCommentClick(e) && onpick(para.id, e));
						// writing mode: a single click puts the editing cursor at that point (links and buttons keep their own clicks)
						if (!onedit || editing === para.id || window.getSelection()?.type === 'Range') return;
						if (e.target instanceof Element && e.target.closest('a, button')) return;
						startEdit(e, para);
					}}
					data-drop={onmove ? para.id : undefined}
					data-kind={(para.level ?? 0) > 0 ? 'section' : 'paragraph'}
					data-axis="y"
					draggable={onmove && editing !== para.id && !split?.is(para.id) ? 'true' : undefined}
					ondragstart={onmove
						? (e) => {
								editHover.clear();
								dd.start(para.id, (para.level ?? 0) > 0 ? 'section' : 'paragraph', e);
							}
						: undefined}
					ondragend={onmove ? () => dd.end() : undefined}
					ondblclick={!onedit && onwrite ? (e) => startEdit(e, para) : undefined}
					onpointerenter={ondelete && !editing
						? (e) => pointerMoved(e) && editHover.enter({ id: para.id, kind: (para.level ?? 0) > 0 ? 'section' : 'paragraph', el: e.currentTarget })
						: undefined}
					onpointerleave={ondelete ? (e) => pointerMoved(e) && editHover.leave() : undefined}
					class="para-row relative flex items-baseline gap-2 rounded py-1.5 {compact ? 'isolate overflow-hidden pl-1' : 'pl-6'} {hidden.has(para.id) ? 'h-0 overflow-hidden py-0!' : ''} {ondelete ? 'min-h-12.5 pr-12' : 'pr-1'} {oncomment ? 'cursor-pointer hover:bg-accent/10' : ''} {onpick ? (split?.is(para.id) ? 'cursor-text' : 'cursor-pointer') : ''} {cursor?.type === 'gap' ? 'focus:outline-0' : 'focus:outline-2 focus:outline-accent'} {dd.dragId === para.id ? 'opacity-40' : ''} {dd.classes(para.id, 'y') || (ondelete && !dd.dragId && editHover.is(para.id) ? 'bg-grey2/15 outline-2 outline-taupe3' : '')} {picked?.has(para.id) ? 'bg-accent/25 outline-2 outline-accent' : marked.has(para.id) ? 'bg-accent/15' : ''}"
				>
					{#if foldable.has(para.id)}
						<button type="button" aria-label={folded.has(para.id) ? 'Expand this section' : 'Collapse this section'} aria-expanded={!folded.has(para.id)} use:tip={folded.has(para.id) ? 'Expand this section' : 'Collapse this section'} onclick={(e) => { e.stopPropagation(); toggleFold(para.id); }} class="absolute top-1.5 left-1 text-grey3 hover:text-dark">{#if folded.has(para.id)}<ChevronRight width={16} height={16} />{:else}<ChevronDown width={16} height={16} />{/if}</button>
					{/if}
					{#if compact}{@render watermark(para.originalIndex)}{:else}<span class="w-9 shrink-0 text-right text-xs text-gray-500 tabular-nums">{para.originalIndex}</span>{/if}
					{#if editing === para.id}
						<p
							use:editable={{ text: para.text, caret: editCaret, onfinish: (t) => finishEdit(para.id, t), onenter: (r) => onnewitem?.(para.id, r), markdown }}
							style={(para.level ?? 0) === 0 ? 'margin-inline: var(--ta-mxp, 0%)' : undefined}
							class="flex-1 whitespace-pre-wrap outline-none {(para.level ?? 0) === 0 ? 'para-text' : ''}"
						></p>
					{:else if split?.is(para.id)}
						<!-- the plain text, so that the cursor's place is a place in the paragraph's own words -->
						<p data-split-text style={(para.level ?? 0) === 0 ? 'margin-inline: var(--ta-mxp, 0%)' : undefined} class="flex-1 whitespace-pre-wrap select-none {(para.level ?? 0) === 0 ? 'para-text' : ''}">{para.text.slice(0, split.at ?? 0)}{#if split.at !== null}<span data-split-caret aria-hidden="true" class="split-caret"></span>{/if}{para.text.slice(split.at ?? 0)}</p>
					{:else}
						{@render body(para, 'main-')}
					{/if}
				</div>
			{:else}
				<p class="text-sm text-gray-500">{empty}</p>
			{/each}
			{#if oninject && paragraphs.length > 0}{@render gapEl(paragraphs[paragraphs.length - 1].id, 'after')}{/if}
		</div>
		{#if comments}
			<aside aria-label="Comments" class="w-2/5 min-w-0 self-stretch border-taupe2 {commentsLeft ? 'border-r' : 'border-l'}" style="padding-block: {PAGE_PAD_TOP}">
				{#if comments.length}
					<CommentFlow {comments} root={mainContent} attribute="data-para" onlit={(c) => (pointed = c)} />
				{:else}
					<p class="px-3 py-2 text-sm text-grey3">No comments yet. Click a paragraph or a section header to leave one, or shift- or ⌘/Ctrl-click several first.</p>
				{/if}
			</aside>
		{/if}
		</div>
		{#if matter}<MatterBar sections={matter.back} label="Back matter" edge="bottom" {markdown} />{/if}
		</div>
		{#if foldable.size}
			<!-- fold every section or open every section: in the page's bottom right corner, one above the other -->
			<div class="absolute right-3 bottom-3 z-20 flex flex-col gap-1">
				<button type="button" onclick={collapseAll} aria-label="Collapse all" use:tip={'Collapse all'} class="inline-flex items-center justify-center rounded-md border border-taupe3 bg-taupe1 p-1 text-dark shadow-sm hover:bg-taupe2"><ChevronsDownUp /></button>
				<button type="button" onclick={expandAll} aria-label="Expand all" use:tip={'Expand all'} class="inline-flex items-center justify-center rounded-md border border-taupe3 bg-taupe1 p-1 text-dark shadow-sm hover:bg-taupe2"><ChevronsUpDown /></button>
			</div>
		{/if}
		{#if comments && onflipcomments}
			<!-- flip: at the foot of the page, on the line between the text and the comments -->
			<button
				type="button"
				aria-label="Flip the comments to the other side"
				use:tip={commentsLeft ? 'Comments to the right' : 'Comments to the left'}
				onclick={onflipcomments}
				class="raised absolute bottom-2 z-20 inline-flex -translate-x-1/2 items-center justify-center rounded-full p-1.5 text-dark shadow-md hover:bg-taupe2!"
				style="left: {commentsLeft ? 40 : 60}%"
			><SwapHorizontal width={20} height={20} /></button>
		{/if}
		</div>
		</div>
	</div>

	<!-- Both minimap columns side by side, with the jump buttons spanning the two of them -->
	{#if paragraphs.length > 0}
		{@const synW = PAD * 2 + laneCount * LANE_W + (laneCount - 1) * LANE_GAP}
		<div class="flex shrink-0 flex-col">
		{#if synopsis}
			<!-- jump to the top: a small caret spanning both columns -->
			<button
				type="button"
				aria-label="Jump to top"
				use:tip={'Jump to top'}
				onclick={() => mainEl?.scrollTo({ top: 0 })}
				class="flex shrink-0 items-center justify-center border-l border-taupe2 bg-taupe1 text-taupe5 hover:bg-taupe2"
				style="height: 21px"
			>
				<svg viewBox="0 0 20 20" fill="currentColor" style="height: 15px; width: 15px"><path d="M4 13l6-6 6 6-1.4 1.4L10 9.8l-4.6 4.6z" /></svg>
			</button>
		{/if}
		<div class="flex min-h-0 flex-1">
		<div
			role="separator"
			aria-orientation="vertical"
			aria-label="Resize the regional minimap"
			aria-valuenow={miniWidth}
			aria-valuemin={MINI_MIN}
			aria-valuemax={MINI_MAX}
			tabindex="0"
			onpointerdown={miniResizeStart}
			onpointermove={miniResizeMove}
			onpointerup={miniResizeEnd}
			onpointercancel={miniResizeEnd}
			onlostpointercapture={miniResizeEnd}
			onkeydown={miniResizeKey}
			class="w-1 shrink-0 cursor-col-resize touch-none transition-colors hover:bg-accent {miniResizing ? 'bg-accent' : 'bg-transparent'}"
		></div>
		<!-- Overview column: tiny copy of the whole text, scrolls in response -->
		<div
			bind:this={miniEl}
			role="presentation"
			data-minimap="Regional Linear Minimap"
			aria-label="Regional Linear Minimap"
			onpointerdown={miniDown}
			onpointermove={miniMove}
			onpointerup={() => (draggingMini = false)}
			onpointercancel={() => (draggingMini = false)}
			class="shrink-0 cursor-pointer touch-none select-none overflow-x-hidden overflow-y-auto border-l border-taupe2 bg-taupe1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
			style="width: {miniWidth}px"
		>
			<div bind:this={miniContent} class="relative overflow-hidden" style="height: {m.mmH}px">
				<!-- Same markup and width as the main text, so every line wraps identically,
				     then shrunk to fit the column -->
				<div
					bind:this={miniInner}
					class="absolute top-0 left-0 origin-top-left"
					style="width: {m.w}px; padding: {PAGE_PAD_TOP} {padX}; font-size: {zoom * TEXT_SIZE}em; line-height: {TEXT_LINE}; transform: scale({m.k})"
				>
					{#each visible as para (para.id)}
						{#if oninject}<div data-gap class="h-5 {hidden.has(para.id) ? 'hidden' : ''}"></div>{/if}
						<div class="para-row relative flex items-baseline gap-2 py-1.5 {compact ? 'isolate overflow-hidden pl-1' : 'pl-6'} pr-1 {hidden.has(para.id) ? 'h-0 overflow-hidden py-0!' : ''}">
							{#if compact}{@render watermark(para.originalIndex, true)}{:else}<span class="w-9 shrink-0 text-right text-xs text-gray-500 tabular-nums">{para.originalIndex}</span>{/if}
							{@render body(para, 'mini-')}
						</div>
					{/each}
					{#if oninject && paragraphs.length > 0}<div data-gap class="h-5"></div>{/if}
				</div>

				<!-- Marker showing what the main area currently displays -->
				<div
					class="pointer-events-none absolute inset-x-0 {compact ? 'rounded-xs border' : 'border-y'}"
					style="--c: {markerColor ?? 'var(--color-taupe2)'}; --edge: {markerColor ? 100 : 50}%; --fill: {markerColor ? 20 : 50}%; border-color: {compact ? 'var(--color-accent)' : 'color-mix(in srgb, var(--c) var(--edge), transparent)'}; background-color: color-mix(in srgb, var(--c) var(--fill), transparent); top: {m.mTop}px; height: {m.mH}px"
				></div>
			</div>
		</div>

		<!-- Synopsis column: the whole text at once, no scrolling, as gray blips -->
		{#if synopsis}
		<div class="flex shrink-0 flex-col border-l border-taupe2 bg-taupe1" style="width: {synW}px">
		<div
			bind:this={synEl}
			role="presentation"
			data-synopsis
			data-minimap="Global Linear Minimap"
			aria-label="Global Linear Minimap"
			onpointermove={synMove}
			class="relative min-h-0 w-full flex-1 select-none"
		>
			<!-- Hover areas: one per top-level section, the whole part of the column it covers -->
			{#each regions as region (region.top)}
				<div
					role="presentation"
					onpointerenter={(e) => {
						hover = region;
						trackTip(e);
					}}
					onpointerleave={() => (hover = null)}
					onclick={() => goToBlip(region.y)}
					class="absolute inset-x-0 cursor-pointer {hover && hover.top === region.top ? 'bg-taupe2' : ''}"
					style="top: {region.top}%; height: {region.h}%"
				></div>
			{/each}

			{#each blips as blip}
				<button
					type="button"
					aria-label="Go to {blip.label}"
					onclick={() => goToBlip(blip.y)}
					onpointerenter={() => (hoverBlip = blip)}
					onpointerleave={() => (hoverBlip = null)}
					class="absolute cursor-pointer rounded-[1px] {blip.color ? '' : blip.minor ? 'bg-gray-200' : 'bg-gray-500'}"
					style="{blip.color ? `background-color: ${blip.color}; ` : ''}left: {PAD + blip.lane * (LANE_W + LANE_GAP)}px; width: {LANE_W}px; top: {blip.top}%; height: max(calc({blip.h}% - {BLIP_GAP}px), 1px)"
				></button>
			{/each}

			<!-- Marker showing what the main area currently displays -->
			<div
				class="pointer-events-none absolute inset-x-0 border-y border-accent bg-accent/20"
				style="top: {(m.top / m.sh) * 100}%; height: {(m.ch / m.sh) * 100}%"
			></div>

			<!-- Tooltip, to the left of the column. Over a blip: the section and its ancestors,
			     one per line, outermost first. Elsewhere in a top-level section's area: its title. -->
			{#if tipLines.length > 0}
				{@const half = tipLines.length * 11 + 6}
				<div
					role="tooltip"
					class="pointer-events-none absolute right-full z-30 mr-2 w-max max-w-64 -translate-y-1/2 rounded-2xl border border-taupe3 bg-taupe1 px-3 py-1.5 text-xs text-taupe5 shadow-lg"
					style="top: clamp({half}px, {tipY}px, calc(100% - {half}px))"
				>
					<MinimapTooltip lines={tipLines} />
				</div>
			{/if}
		</div>
		</div>
		{/if}
		</div>
		{#if synopsis}
			<!-- jump to the bottom: spans both columns -->
			<button
				type="button"
				aria-label="Jump to bottom"
				use:tip={'Jump to bottom'}
				onclick={() => mainEl?.scrollTo({ top: mainEl.scrollHeight })}
				class="flex shrink-0 items-center justify-center border-l border-taupe2 bg-taupe1 text-taupe5 hover:bg-taupe2"
				style="height: 21px"
			>
				<svg viewBox="0 0 20 20" fill="currentColor" style="height: 15px; width: 15px"><path d="M4 7l1.4-1.4L10 10.2l4.6-4.6L16 7l-6 6z" /></svg>
			</button>
		{/if}
		</div>
	{/if}
</div>
