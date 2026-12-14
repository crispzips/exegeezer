/**
 * Tree view's layouts: d3 pictures of one structured text's hierarchy (the text, its sections
 * and their paragraphs). Each draws into an empty <svg> from the text and the view's state
 * (what is opened or folded, which paragraphs are selected); a click changes that state and the
 * viewer draws again.
 */
import * as d3 from 'd3';
import { buildSections } from '#lib/utilities/buildSections.js';
import { colorSections, MATTER_COLOR } from '#lib/utilities/sectionColor.js';
import { menuTip } from '#lib/utilities/menuTip.svelte.js';

/** @typedef {'icicle' | 'cascaded' | 'tangled' | 'indented' | 'cluster'} TreeLayout */
/** a node of the text: the text itself, a section, a paragraph, or a bundle (a run of sibling paragraphs, folded by default)
 * `size` is its label's font size: paragraphs (and bundles) the smallest legible, each level up a little larger.
 * @typedef {{ id: string, kind: 'text' | 'section' | 'paragraph' | 'bundle', name: string, color: string, total: number, size: number, full?: string, children?: TreeDatum[] }} TreeDatum */
/** the most of a paragraph's text kept as its `full` label (for layouts that show as much of it as fits) */
const FULL = 300;
/** @typedef {d3.HierarchyNode<TreeDatum>} TreeNode */
/**
 * What a layout is drawn from besides the text. `toggled` holds the keys of bundles that are open and of
 * sections that are folded; `zoom` is the icicle's zoomed-in section, kept by the icicle itself (not a redraw).
 * @typedef {{ toggled: Set<string>, selected: Set<string>, zoom: { id: string | null } }} TreeState
 * `editing` (writing mode): a click on a section also selects it, as well as folding or unfolding it (in the icicle, zooming).
 * @typedef {{ width: number, height: number, editing?: boolean, state: TreeState, onselect: (id: string, more: boolean) => void, ontoggle: (key: string) => void }} Frame
 */

/** in the menu's order, with their names */
export const TREE_LAYOUTS = /** @type {const} */ ([
	['icicle', 'Zoomable icicle'],
	['cascaded', 'Cascaded treemap'],
	['tangled', 'Tangled tree'],
	['indented', 'Indented tree'],
	['cluster', 'Cluster tree']
]);

const ROOT_COLOR = 'var(--color-taupe4)';
const INK = 'var(--color-dark)';
const LINK = 'var(--color-taupe4)';
const BACK = 'var(--color-taupe1)';
const FONT = 11;
/** a paragraph's label size, about 6pt: the smallest legible */
const SMALLEST = 8;
/** how much larger each level up the hierarchy is */
const STEP = 1.5;

/** the words of a paragraph, markdown marks aside */
const plain = (/** @type {string} */ t) =>
	t
		.replace(/\[\^[^\]]*\]/g, '')
		.replace(/[*_`#>[\]]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
/** a paragraph's label: its first few words */
const opening = (/** @type {string} */ t, n = 6) => {
	const w = plain(t).split(' ');
	return w.length > n ? w.slice(0, n).join(' ') + '…' : w.join(' ');
};

/**
 * The text as a tree: the text at the root, sections inside it, paragraphs as leaves, each counting its words.
 * @param {import('#lib/utilities/buildSections.js').Paragraph[]} paragraphs
 * @param {string} title
 * @returns {TreeDatum}
 */
export function treeOf(paragraphs, title) {
	const tree = buildSections(paragraphs);
	const colors = colorSections(tree);
	/** how deep the sections go (top-level sections are 1) @param {import('#lib/utilities/buildSections.js').SectionChild[]} list @returns {number} */
	const depthOf = (list) => d3.max(list, (n) => (n.kind === 'section' ? 1 + depthOf(n.children) : 0)) ?? 0;
	const deepest = depthOf(tree);
	/** a section's label size: the deepest sections one step above paragraphs, each level up a step more */
	const sizeAt = (/** @type {number} */ depth) => SMALLEST + STEP * (deepest - depth + 1);
	/** @param {import('#lib/utilities/buildSections.js').SectionChild[]} list @param {string} color @param {number} depth @returns {TreeDatum[]} */
	const walk = (list, color, depth) =>
		list.map((n) => {
			if (n.kind === 'paragraph') {
				const words = plain(n.paragraph.text).split(' ').filter(Boolean).length;
				return { id: n.paragraph.id, kind: 'paragraph', name: opening(n.paragraph.text) || '(blank)', full: plain(n.paragraph.text).slice(0, FULL), color: `color-mix(in srgb, ${color} 55%, ${BACK})`, total: Math.max(1, words), size: SMALLEST };
			}
			const own = n.header.frontmatter || n.header.backmatter ? MATTER_COLOR : (colors.get(n.id) ?? ROOT_COLOR);
			const children = walk(n.children, own, depth + 1);
			return { id: n.id, kind: 'section', name: n.title || 'Untitled section', color: own, total: children.length ? d3.sum(children, (c) => c.total) : 1, size: sizeAt(depth), children: children.length ? children : undefined };
		});
	const children = walk(tree, ROOT_COLOR, 1);
	return { id: 'text', kind: 'text', name: title || 'Untitled', color: ROOT_COLOR, total: children.length ? d3.sum(children, (c) => c.total) : 1, size: sizeAt(0), children };
}

/** the same tree with every run of two or more sibling paragraphs gathered into a bundle @param {TreeDatum} d @returns {TreeDatum} */
function bundled(d) {
	if (!d.children) return d;
	/** @type {TreeDatum[]} */
	const out = [];
	/** @type {TreeDatum[]} */
	let run = [];
	const flush = () => {
		if (run.length > 1) out.push({ id: `bundle:${run[0].id}`, kind: 'bundle', name: `${run.length} paragraphs`, color: run[0].color, total: d3.sum(run, (p) => p.total), size: SMALLEST, children: run });
		else out.push(...run);
		run = [];
	};
	for (const c of d.children) {
		if (c.kind === 'paragraph') run.push(c);
		else {
			flush();
			out.push(bundled(c));
		}
	}
	flush();
	return { ...d, children: out };
}

/** every foldable thing's key: each section and each bundle @param {TreeDatum} data */
export function foldKeys(data) {
	/** @type {{ sections: string[], bundles: string[] }} */
	const keys = { sections: [], bundles: [] };
	const walk = (/** @type {TreeDatum} */ d) => {
		if (d.kind === 'section' && d.children) keys.sections.push(d.id);
		if (d.kind === 'bundle') keys.bundles.push(d.id);
		d.children?.forEach(walk);
	};
	walk(bundled(data));
	return keys;
}

/**
 * The d3 hierarchy a layout draws: closed bundles and folded sections hide their children, but still weigh all their words.
 * @param {TreeDatum} data @param {TreeState} state @param {{ bundles?: boolean }} [opts]
 * @returns {TreeNode}
 */
function hierarchyOf(data, state, { bundles = false } = {}) {
	const hidden = (/** @type {TreeDatum} */ d) => (d.kind === 'bundle' ? !state.toggled.has(d.id) : d.kind === 'section' && state.toggled.has(d.id));
	const root = d3.hierarchy(bundles ? bundled(data) : data, (d) => (hidden(d) ? null : d.children));
	root.eachAfter((n) => (/** @type {any} */ (n).value = n.children ? d3.sum(n.children, (c) => c.value ?? 0) : n.data.total));
	return root;
}
/** whether a node has children hidden (a closed bundle, a folded section) */
const folded = (/** @type {TreeNode} */ d) => !!d.data.children && !d.children;
const selected = (/** @type {TreeNode} */ d, /** @type {Frame} */ f) => (d.data.kind === 'paragraph' || d.data.kind === 'section') && f.state.selected.has(d.data.id);
/** whether a click on a section selects it as well (writing mode) */
const picks = (/** @type {TreeNode} */ d, /** @type {Frame} */ f) => !!f.editing && d.data.kind === 'section';

/** a node's name for a tooltip: its path down from the text */
const titleOf = (/** @type {TreeNode} */ d) =>
	d
		.ancestors()
		.reverse()
		.map((a) => a.data.name)
		.join(' / ');
/** the shared tooltip bubble (as `use:tip` shows it), below the pointer, for each node of a selection */
const hoverTip = (/** @type {d3.Selection<any, any, any, any>} */ sel) =>
	sel
		.on('pointerenter.tip pointermove.tip', (/** @type {PointerEvent} */ e, /** @type {TreeNode} */ d) => {
			menuTip.owner = /** @type {HTMLElement} */ (e.currentTarget);
			menuTip.text = titleOf(d);
			menuTip.cx = e.clientX;
			menuTip.bottom = e.clientY + 12;
			menuTip.top = e.clientY - 12;
			menuTip.place = 'below';
		})
		.on('pointerleave.tip', (/** @type {PointerEvent} */ e) => {
			if (menuTip.owner !== e.currentTarget) return;
			menuTip.owner = null;
			menuTip.text = '';
		});
/** whether a click adds to the selection (Cmd on a Mac, Ctrl elsewhere) rather than replacing it */
const adding = (/** @type {MouseEvent} */ e) => e.metaKey || e.ctrlKey;
/**
 * What a click on a node does: a paragraph is selected (with Cmd/Ctrl, added to the selection or let go);
 * a bundle opens or closes; a section folds or unfolds (and in writing mode is selected too).
 * @param {Frame} f
 */
const clickFor = (f) => (/** @type {MouseEvent} */ e, /** @type {TreeNode} */ d) => {
	if (d.data.kind === 'paragraph') return f.onselect(d.data.id, adding(e));
	if (picks(d, f)) f.onselect(d.data.id, adding(e));
	if (d.data.kind === 'bundle' || (d.data.kind === 'section' && d.data.children)) f.ontoggle(d.data.id);
};
/** whether a node does anything when clicked */
const clickable = (/** @type {TreeNode} */ d, /** @type {Frame} */ f) => d.data.kind === 'paragraph' || d.data.kind === 'bundle' || (d.data.kind === 'section' && (!!f.editing || !!d.data.children));
/** text that stays legible over lines: a halo of the page colour */
const halo = (/** @type {d3.Selection<any, any, any, any>} */ s) => s.attr('stroke', BACK).attr('stroke-width', 3).attr('stroke-linejoin', 'round').attr('paint-order', 'stroke');
/** a node's dot: filled when it hides children, ringed in ink when it is a selected paragraph */
const dot = (/** @type {d3.Selection<any, TreeNode, any, any>} */ node, /** @type {Frame} */ f, r = 3.5) =>
	node
		.append('circle')
		.attr('r', (d) => (selected(d, f) ? r + 1.5 : r))
		.attr('fill', (d) => (folded(d) || (d.children && d.depth === 0) || selected(d, f) ? d.data.color : BACK))
		.attr('stroke', (d) => (selected(d, f) ? INK : d.data.color))
		.attr('stroke-width', (d) => (selected(d, f) ? 2 : 1.5));
const weight = (/** @type {TreeNode} */ d, /** @type {Frame} */ f) => (selected(d, f) ? 'bold' : null);

/** the widest label among some nodes, in pixels (roughly) */
const labelWidth = (/** @type {TreeNode[]} */ nodes) => Math.min(260, d3.max(nodes, (d) => d.data.name.length * d.data.size * 0.6) ?? 0);
/** a node's label size */
const sizeOf = (/** @type {TreeNode} */ d) => d.data.size;

/**
 * Lift every label onto a layer above everything else drawn, so no bar, card, line or dot covers it. Each keeps its
 * place (its node's transform comes with it) and still answers clicks and hovers as its node does.
 * @param {d3.Selection<SVGSVGElement, any, any, any>} svg
 */
function raiseLabels(svg) {
	const texts = svg.selectAll('text').nodes();
	const top = svg.append('g');
	for (const text of texts) {
		const holder = /** @type {Element} */ (text.parentNode);
		const g = top.append('g').attr('transform', holder.getAttribute('transform')).node();
		g?.appendChild(text);
		const from = d3.select(holder),
			to = d3.select(/** @type {Element} */ (text));
		for (const type of ['click', 'pointerenter.tip', 'pointermove.tip', 'pointerleave.tip']) {
			const listener = from.on(type);
			if (listener) to.on(type, listener);
		}
		to.style('cursor', from.style('cursor'));
	}
}

/** how faint everything is that is neither selected, nor holds something selected, nor lies inside a selected section */
const FADED = 0.18;
/**
 * While paragraphs (or sections) are selected, fade everything but them, their ancestors (the bundles, sections and text that
 * hold them, folded or not) and whatever is inside a selected section, and draw the lines down to them in their sections' colours. Each node, label and line is
 * faded once (not again through what it is drawn inside).
 * @param {d3.Selection<SVGSVGElement, any, any, any>} svg @param {Frame} f
 */
function highlight(svg, f) {
	const chosen = f.state.selected;
	if (!chosen.size) return;
	/** @type {WeakMap<TreeDatum, boolean>} */
	const memo = new WeakMap();
	/** whether a node is a selected paragraph or holds one @param {TreeDatum} d @returns {boolean} */
	const holds = (d) => {
		let v = memo.get(d);
		if (v === undefined) memo.set(d, (v = chosen.has(d.id) || !!d.children?.some(holds)));
		return v;
	};
	/** whether a node stays bright: it is selected or holds something selected, or a selected section holds it @param {TreeNode} n */
	const bright = (n) => holds(n.data) || (typeof n.ancestors === 'function' && n.ancestors().some((a) => a.data.kind === 'section' && chosen.has(a.data.id)));
	/** a line's colour: that of the section it runs within (its nearest section, from its lower end up) @param {TreeNode} n */
	const lineColor = (n) => {
		let a = /** @type {TreeNode | null} */ (n);
		while (a && a.data.kind !== 'section') a = a.parent;
		return a ? a.data.color : ROOT_COLOR;
	};
	svg.selectAll('*').each(function (x) {
		const el = /** @type {Element & { __data__?: any }} */ (this);
		if (!x || x === /** @type {any} */ (el.parentNode)?.__data__) return;
		const item = /** @type {any} */ (x);
		if (item.source && item.target) {
			// a line: lit when it leads down to something selected, or runs inside a selected section
			if (!bright(item.target)) return void d3.select(el).attr('opacity', FADED);
			const line = el.tagName === 'path' ? el : el.querySelector('path:last-of-type');
			if (line) d3.select(line).attr('stroke', lineColor(item.target)).attr('stroke-width', 2.5);
		} else if (item.data && item.depth !== undefined && !bright(item)) d3.select(el).attr('opacity', FADED);
	});
}

/** an svg-unique id, for clip paths */
let uid = 0;
const nextId = (/** @type {string} */ name) => `${name}-${++uid}`;

// ---- Zoomable icicle: the hierarchy as nested bars, left to right, the text itself not shown; a click zooms into a section
// (or unfolds a folded one) ----
/** @param {SVGSVGElement} el @param {TreeDatum} data @param {Frame} f */
function zoomableIcicle(el, data, f) {
	const { width, height } = f;
	const zoom = f.state.zoom;
	const source = hierarchyOf(data, f.state);
	// three levels across at a time, the text's own column off to the left
	const column = width / Math.min(3, Math.max(1, source.height));
	const root = d3.partition().size([height, (source.height + 1) * column])(/** @type {any} */ (source));
	const svg = d3.select(el).attr('width', width).attr('height', height).attr('viewBox', [0, 0, width, height]).style('font', `${FONT}px sans-serif`);
	/** where each node goes with `p` zoomed into: p fills the height; the text has no column, a section keeps its own as the first */
	const place = (/** @type {any} */ p) =>
		root.each((/** @type {any} */ d) => {
			const left = p.depth === 0 ? p.y1 : p.y0;
			d.target = { x0: ((d.x0 - p.x0) / (p.x1 - p.x0)) * height, x1: ((d.x1 - p.x0) / (p.x1 - p.x0)) * height, y0: d.y0 - left, y1: d.y1 - left };
		});
	/** @type {any} */
	let focus = (zoom.id && root.descendants().find((d) => d.data.id === zoom.id)) || root;
	place(focus);
	const cell = svg
		.selectAll('g')
		.data(root.descendants().filter((d) => d.depth > 0))
		.join('g')
		.attr('transform', (/** @type {any} */ d) => `translate(${d.target.y0},${d.target.x0})`)
		.style('cursor', (d) => (d.data.kind === 'text' ? null : 'pointer'))
		.on('click', clicked)
		.call(hoverTip);
	const visible = (/** @type {any} */ d) => d.y1 <= width && d.y0 >= 0 && d.x1 - d.x0 > 16;
	const rectHeight = (/** @type {any} */ d) => d.x1 - d.x0 - Math.min(1, (d.x1 - d.x0) / 2);
	const rect = cell
		.append('rect')
		.attr('width', (d) => d.y1 - d.y0 - 1)
		.attr('height', (/** @type {any} */ d) => rectHeight(d.target))
		.attr('fill', (d) => d.data.color)
		.attr('stroke', (d) => (selected(d, f) ? INK : null))
		.attr('stroke-width', 2);
	// the labels on a layer of their own above every bar, each clipped to its own bar (the clip resizing with it as it zooms)
	const label = svg
		.append('g')
		.attr('pointer-events', 'none')
		.selectAll('g')
		.data(root.descendants().filter((d) => d.depth > 0))
		.join('g')
		.attr('transform', (/** @type {any} */ d) => `translate(${d.target.y0},${d.target.x0})`);
	const clip = label
		.append('clipPath')
		.attr('id', (/** @type {any} */ d) => (d.clipUid = nextId('clip')))
		.append('rect')
		.attr('width', (d) => Math.max(0, d.y1 - d.y0 - 1))
		.attr('height', (/** @type {any} */ d) => rectHeight(d.target));
	const text = label
		.append('text')
		.attr('clip-path', (/** @type {any} */ d) => `url(#${d.clipUid})`)
		.style('user-select', 'none')
		.attr('pointer-events', 'none')
		.attr('class', 'fill-on-hue')
		.attr('fill', 'var(--color-on-hue)')
		.attr('font-weight', (d) => weight(d, f))
		.attr('font-size', sizeOf)
		.attr('x', 4)
		.attr('y', (d) => sizeOf(d) + 3)
		.attr('fill-opacity', (/** @type {any} */ d) => +visible(d.target))
		.text((d) => d.data.name);
	highlight(svg, f);

	/** @param {MouseEvent} e @param {any} p */
	function clicked(e, p) {
		if (p.data.kind === 'paragraph') return f.onselect(p.data.id, adding(e));
		if (picks(p, f)) f.onselect(p.data.id, adding(e));
		if (folded(p)) return f.ontoggle(p.data.id);
		// the section zoomed into is the first column: clicking it zooms back out a level
		focus = focus === p ? p.parent : p;
		zoom.id = focus.depth ? focus.data.id : null;
		place(focus);
		const t = cell.transition().duration(750).attr('transform', (/** @type {any} */ d) => `translate(${d.target.y0},${d.target.x0})`);
		rect.transition(/** @type {any} */ (t)).attr('height', (/** @type {any} */ d) => rectHeight(d.target));
		// the labels aren't inside the bars, so they can't share the bars' transition: they get their own, in step
		const lt = label.transition().duration(750).attr('transform', (/** @type {any} */ d) => `translate(${d.target.y0},${d.target.x0})`);
		clip.transition(/** @type {any} */ (lt)).attr('height', (/** @type {any} */ d) => rectHeight(d.target));
		text.transition(/** @type {any} */ (lt)).attr('fill-opacity', (/** @type {any} */ d) => +visible(d.target));
	}
}

// ---- Cascaded treemap: each level of sections a raised card on its parent, holding the paragraphs ----
/** @param {SVGSVGElement} el @param {TreeDatum} data @param {Frame} f */
function cascadedTreemap(el, data, f) {
	const { width, height } = f;
	const root = d3.treemap().size([width, height]).paddingOuter(3).paddingTop((d) => d.data.size + 7).paddingInner(0).round(true)(/** @type {any} */ (hierarchyOf(data, f.state).sort((a, b) => (b.value ?? 0) - (a.value ?? 0))));
	const svg = d3.select(el).attr('width', width).attr('height', height).attr('viewBox', [0, 0, width, height]).style('font', `${FONT}px sans-serif`);
	const shadow = nextId('shadow');
	svg.append('filter').attr('id', shadow).append('feDropShadow').attr('flood-opacity', 0.3).attr('dx', 0).attr('stdDeviation', 3);
	const node = svg
		.selectAll('g')
		.data(d3.group(root, (d) => d.height))
		.join('g')
		.attr('filter', `url(#${shadow})`)
		.selectAll('g')
		.data((d) => d[1])
		.join('g')
		.attr('transform', (d) => `translate(${d.x0},${d.y0})`)
		.style('cursor', (/** @type {any} */ d) => (clickable(d, f) ? 'pointer' : null))
		.on('click', /** @type {any} */ (clickFor(f)))
		.call(hoverTip);
	node.append('rect')
		.attr('id', (/** @type {any} */ d) => (d.leafUid = nextId('leaf')))
		.attr('fill', (/** @type {any} */ d) => d.data.color)
		// a hairline in the labels' colour round every compartment, so even an unlabelled one shows its edges; siblings touch
		// (no inner padding), so their hairlines fall on the same line instead of doubling. A selected paragraph's is a thick ink line
		.attr('stroke', (/** @type {any} */ d) => (selected(d, f) ? INK : 'var(--color-on-hue)'))
		.attr('stroke-width', (/** @type {any} */ d) => (selected(d, f) ? 2 : 0.5))
		.attr('width', (d) => d.x1 - d.x0)
		.attr('height', (d) => d.y1 - d.y0);
	node.append('clipPath')
		.attr('id', (/** @type {any} */ d) => (d.clipUid = nextId('clip')))
		.append('use')
		.attr('href', (/** @type {any} */ d) => `#${d.leafUid}`);
	node.append('text')
		.attr('clip-path', (/** @type {any} */ d) => `url(#${d.clipUid})`)
		.attr('class', 'fill-on-hue')
		.attr('fill', 'var(--color-on-hue)')
		.attr('font-weight', (/** @type {any} */ d) => weight(d, f))
		.attr('font-size', sizeOf)
		.attr('pointer-events', 'none')
		.attr('x', 3)
		.attr('y', (d) => sizeOf(d) + 3)
		.text((d) => d.data.name);
	raiseLabels(svg);
	highlight(svg, f);
}

// ---- Tangled tree: a column per level, each node a bar, and metro lines bundled from each parent ----
/** @param {SVGSVGElement} el @param {TreeDatum} data @param {Frame} f */
function tangledTree(el, data, f) {
	const root = hierarchyOf(data, f.state, { bundles: true });
	const levels = d3.range(root.height + 1).map(() => /** @type {any[]} */ ([]));
	root.eachBefore((d) => levels[d.depth].push(d));
	const rowGap = 22,
		c = 12,
		bundleGap = 6;
	// each parent's children are one bundle, with its own track just before the children's column, the last parent's nearest
	const tracks = levels.map((level) => level.filter((d) => d.children));
	tracks.forEach((list) => list.forEach((b, j) => (b.track = list.length - 1 - j)));
	// the columns stand far enough apart for the labels and the tracks between them
	const levelGap = Math.max(150, labelWidth(levels.slice(0, -1).flat()) + 24 + (d3.max(tracks, (l) => l.length) ?? 0) * bundleGap);
	levels.forEach((level, i) => {
		level.forEach((d, j) => {
			d.x = 40 + i * levelGap;
			d.y = 30 + j * rowGap;
		});
	});
	// a parent sits level with the middle of its children, where that doesn't overlap its neighbours
	for (let i = levels.length - 2; i >= 0; i--) {
		let floor = -Infinity;
		for (const d of levels[i]) {
			const want = d.children ? d3.mean(d.children, (/** @type {any} */ k) => k.y) : d.y;
			d.y = Math.max(want, floor + rowGap);
			floor = d.y;
		}
	}
	const height = (d3.max(root.descendants(), (/** @type {any} */ d) => d.y) ?? 0) + 30;
	const right = labelWidth(levels[levels.length - 1]);
	const width = Math.max(f.width, 40 + root.height * levelGap + right + 20);
	const svg = d3
		.select(el)
		.attr('width', width)
		.attr('height', Math.max(height, f.height))
		.style('font', `${FONT}px sans-serif`);
	/** a parent-to-child line: across, round the corner, down or up the parent's track, round again, across */
	const path = (/** @type {any} */ l) => {
		const s = l.source,
			t = l.target;
		const xb = t.x - 12 - (s.track ?? 0) * bundleGap;
		const dir = Math.sign(t.y - s.y);
		const r = Math.min(c, Math.abs(t.y - s.y) / 2);
		if (!dir) return `M${s.x},${s.y}L${t.x},${t.y}`;
		return `M${s.x},${s.y}L${xb - r},${s.y}Q${xb},${s.y} ${xb},${s.y + dir * r}L${xb},${t.y - dir * r}Q${xb},${t.y} ${xb + r},${t.y}L${t.x},${t.y}`;
	};
	const links = svg.append('g').attr('fill', 'none').selectAll('g').data(root.links()).join('g');
	links.append('path').attr('d', path).attr('stroke', BACK).attr('stroke-width', 5);
	links.append('path')
		.attr('d', path)
		.attr('stroke', (/** @type {any} */ l) => l.source.data.color)
		.attr('stroke-width', 2);
	const node = svg
		.append('g')
		.selectAll('g')
		.data(root.descendants())
		.join('g')
		.attr('transform', (/** @type {any} */ d) => `translate(${d.x},${d.y})`)
		.style('cursor', (d) => (clickable(d, f) ? 'pointer' : null))
		.on('click', /** @type {any} */ (clickFor(f)))
		.call(hoverTip);
	// a bar per node; a closed bundle's bar is hollow, a selected paragraph's ringed in ink
	node.append('path')
		.attr('d', 'M0,-5L0,5')
		.attr('stroke', INK)
		.attr('stroke-width', (d) => (selected(d, f) ? 11 : 8))
		.attr('stroke-linecap', 'round');
	node.append('path')
		.attr('d', 'M0,-5L0,5')
		.attr('stroke', (d) => (folded(d) ? BACK : d.data.color))
		.attr('stroke-width', 4)
		.attr('stroke-linecap', 'round');
	halo(
		node
			.append('text')
			.attr('x', 6)
			.attr('y', -8)
			.attr('font-size', sizeOf)
			.attr('fill', INK)
			.attr('font-weight', (d) => weight(d, f))
			.text((d) => d.data.name)
	);
	raiseLabels(svg);
	highlight(svg, f);
}

// ---- Indented tree: an outline, one row a node, with its words and paragraphs counted on the right, each with its share:
// a section's of the whole text, a paragraph's (or bundle's) of its section ----
/** @param {SVGSVGElement} el @param {TreeDatum} data @param {Frame} f */
function indentedTree(el, data, f) {
	const root = hierarchyOf(data, f.state, { bundles: true });
	const nodeSize = 17;
	const nodes = root.descendants();
	let i = 0;
	root.eachBefore((/** @type {any} */ d) => (d.index = i++));
	/** paragraphs a node holds, hidden or not */
	const paragraphCount = (/** @type {TreeDatum} */ d) => (d.kind === 'paragraph' ? 1 : d3.sum(d.children ?? [], paragraphCount));
	/** each count, then its share in a column of its own, every column right-aligned so the figures line up */
	const columns = [
		{ label: 'Words', value: (/** @type {TreeNode} */ d) => d.value ?? 0, x: f.width - 190, share: f.width - 145 },
		{ label: 'Paragraphs', value: (/** @type {TreeNode} */ d) => paragraphCount(d.data), x: f.width - 60, share: f.width - 15 }
	];
	/** what a node's share is of: the whole text, for the text and its sections; the section holding it, for a paragraph or bundle */
	const whole = (/** @type {TreeNode} */ d) => {
		if (d.data.kind === 'text' || d.data.kind === 'section') return root;
		let a = d.parent;
		while (a && a.data.kind === 'bundle') a = a.parent;
		return a ?? root;
	};
	/**
	 * A share's colour: one hue, the theme's accent, mixed into the page colour, from faint to full. Each is weighed against
	 * its siblings' (the sections, bundles and lone paragraphs that share its parent; a bundle's paragraphs among
	 * themselves), so the largest among them is full however small its share of the whole. The text is full.
	 * @param {TreeNode} d @param {(d: TreeNode) => number} value
	 */
	const shade = (d, value) => {
		const n = value(d);
		const of = d3.max(d.parent?.children ?? [d], value) ?? n;
		return `color-mix(in srgb, var(--color-accent) ${Math.round(40 + 60 * Math.min(1, of ? n / of : 0))}%, ${BACK})`;
	};
	const percent = (/** @type {number} */ n, /** @type {number} */ of) => (!of ? '' : n > 0 && n / of < 0.005 ? '<1%' : `${Math.round((100 * n) / of)}%`);
	const height = (nodes.length + 1) * nodeSize;
	const svg = d3
		.select(el)
		.attr('width', f.width)
		.attr('height', height)
		.attr('viewBox', [-nodeSize / 2, (-nodeSize * 3) / 2, f.width, height])
		.style('font', `${FONT}px sans-serif`)
		.style('overflow', 'visible');
	// the row under the pointer is lightly shaded across the whole width, so a label can be followed to its figures at the right
	const band = svg
		.append('rect')
		.attr('x', -nodeSize / 2)
		.attr('width', f.width)
		.attr('height', nodeSize)
		.attr('fill', `color-mix(in srgb, var(--color-accent) 12%, transparent)`)
		.attr('pointer-events', 'none')
		.style('display', 'none');
	svg.on('pointermove.row', (/** @type {PointerEvent} */ e) => {
		const ctm = el.getScreenCTM();
		if (!ctm) return;
		const y = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse()).y;
		const row = Math.round(y / nodeSize);
		if (row < 0 || row >= nodes.length) return void band.style('display', 'none');
		band.style('display', null).attr('y', row * nodeSize - nodeSize / 2);
	}).on('pointerleave.row', () => band.style('display', 'none'));
	svg.append('g')
		.attr('fill', 'none')
		.attr('stroke', LINK)
		.selectAll('path')
		.data(root.links())
		.join('path')
		.attr('d', (/** @type {any} */ d) => `M${d.source.depth * nodeSize},${d.source.index * nodeSize}V${d.target.index * nodeSize}h${nodeSize}`);
	const node = svg
		.append('g')
		.selectAll('g')
		.data(nodes)
		.join('g')
		.attr('transform', (/** @type {any} */ d) => `translate(0,${d.index * nodeSize})`)
		.style('cursor', (d) => (clickable(d, f) ? 'pointer' : null))
		.on('click', /** @type {any} */ (clickFor(f)))
		.call(hoverTip);
	dot(node, f).attr('cx', (d) => d.depth * nodeSize);
	node.append('text')
		.attr('dy', '0.32em')
		.attr('x', (d) => d.depth * nodeSize + 6)
		.attr('font-size', sizeOf)
		.attr('fill', INK)
		.attr('font-weight', (d) => weight(d, f))
		.text((d) => d.data.full || d.data.name);
	// a paragraph's words run on until they near the Words column (the widest figure in it, and a gap), where they are cut short with an ellipsis
	const figures = nodes.map((d) => (d.value ?? 0).toLocaleString());
	const widest = d3.max(figures, (t) => t.length) ?? 1;
	const stop = columns[0].x - widest * FONT * 0.65 - 12;
	node.selectAll('text').each(function (/** @type {any} */ d) {
		if (!d.data.full) return;
		const t = /** @type {SVGTextElement} */ (this);
		const room = stop - (d.depth * nodeSize + 6);
		if (t.getComputedTextLength() <= room) return;
		let [lo, hi] = [0, d.data.full.length];
		while (lo < hi) {
			const mid = Math.ceil((lo + hi) / 2);
			t.textContent = d.data.full.slice(0, mid).trimEnd() + '…';
			if (t.getComputedTextLength() <= room) lo = mid;
			else hi = mid - 1;
		}
		t.textContent = lo ? d.data.full.slice(0, lo).trimEnd() + '…' : '…';
	});
	for (const { label, value, x, share } of columns) {
		for (const [at, heading] of /** @type {const} */ ([
			[x, label],
			[share, '%']
		]))
			svg.append('text')
				.attr('dy', '0.32em')
				.attr('y', -nodeSize)
				.attr('x', at)
				.attr('text-anchor', 'end')
				.attr('font-weight', 'bold')
				.attr('fill', INK)
				.text(heading);
		const ink = (/** @type {TreeNode} */ d) => (d.data.kind === 'paragraph' ? 'var(--color-grey3)' : INK);
		halo(
			node
				.append('text')
				.attr('dy', '0.32em')
				.attr('x', x)
				.attr('text-anchor', 'end')
				.attr('fill', ink)
				.text((d) => value(d).toLocaleString())
		);
		halo(
			node
				.append('text')
				.attr('dy', '0.32em')
				.attr('x', share)
				.attr('text-anchor', 'end')
				.attr('fill', (d) => shade(d, value))
				.text((d) => percent(value(d), value(whole(d))))
		);
	}
	raiseLabels(svg);
	highlight(svg, f);
}

// ---- Cluster tree: a dendrogram, each level in its own column; sections fold and unfold ----
/** @param {SVGSVGElement} el @param {TreeDatum} data @param {Frame} f */
function clusterTree(el, data, f) {
	const root = hierarchyOf(data, f.state, { bundles: true });
	const dx = 16;
	const left = labelWidth([root]) + 12;
	const right = labelWidth(root.leaves());
	const dy = Math.max(80, (f.width - left - right) / Math.max(1, root.height));
	d3.cluster().nodeSize([dx, dy])(/** @type {any} */ (root));
	// every node stays in its own level's column: a leaf (a bundle, a lone paragraph, a folded section) beside sections isn't pushed out to the deepest level
	root.each((/** @type {any} */ d) => (d.y = d.depth * dy));
	/** @type {any} */
	const all = root.descendants();
	const x0 = d3.min(all, (/** @type {any} */ d) => d.x) ?? 0,
		x1 = d3.max(all, (/** @type {any} */ d) => d.x) ?? 0;
	const height = x1 - x0 + dx * 2;
	const svg = d3
		.select(el)
		.attr('width', f.width)
		.attr('height', Math.max(height, f.height))
		.attr('viewBox', /** @type {any} */ ([-left, x0 - dx, f.width, Math.max(height, f.height)]))
		.style('font', `${FONT}px sans-serif`);
	svg.append('g')
		.attr('fill', 'none')
		.attr('stroke', LINK)
		.attr('stroke-width', 1.5)
		.selectAll('path')
		.data(root.links())
		.join('path')
		.attr(
			'd',
			/** @type {any} */ (
				d3
					.linkHorizontal()
					.x((/** @type {any} */ d) => d.y)
					.y((/** @type {any} */ d) => d.x)
			)
		);
	const node = svg
		.append('g')
		.selectAll('g')
		.data(all)
		.join('g')
		.attr('transform', (/** @type {any} */ d) => `translate(${d.y},${d.x})`)
		.style('cursor', (/** @type {any} */ d) => (clickable(d, f) ? 'pointer' : null))
		.on('click', /** @type {any} */ (clickFor(f)))
		.call(hoverTip);
	dot(node, f, 3);
	halo(
		node
			.append('text')
			.attr('dy', '0.31em')
			.attr('x', (/** @type {any} */ d) => (d.children ? -6 : 6))
			.attr('text-anchor', (/** @type {any} */ d) => (d.children ? 'end' : 'start'))
			.attr('font-size', sizeOf)
			.attr('fill', INK)
			.attr('font-weight', (/** @type {any} */ d) => weight(d, f))
			.text((/** @type {any} */ d) => d.data.name)
	);
	raiseLabels(svg);
	highlight(svg, f);
}

/** each layout's drawing @type {Record<TreeLayout, (el: SVGSVGElement, data: TreeDatum, f: Frame) => void>} */
export const DRAW = {
	icicle: zoomableIcicle,
	cascaded: cascadedTreemap,
	tangled: tangledTree,
	indented: indentedTree,
	cluster: clusterTree
};
/** the layouts that fill the pane exactly (the others grow to fit and scroll) */
export const FITTED = new Set(['icicle', 'cascaded']);
