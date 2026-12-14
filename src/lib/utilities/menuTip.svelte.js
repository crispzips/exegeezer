/**
 * Tooltips for the vertical menu, styled and behaving like the minimap tooltips: a taupe
 * bubble to the left of the hovered button that appears at once, stays level with the
 * pointer while it moves over the button, and goes when it leaves.
 */
class MenuTip {
	text = $state('');
	/** the section of the documentation the whole tooltip links to (set with `data-tip-help`), or '' */
	help = $state('');
	/** pointer height (px from the top of the window) */
	y = $state(0);
	/** the bubble's right edge: just left of the hovered button (px from the left of the window) */
	x = $state(0);
	/** the hovered button's horizontal centre and bottom edge (for tooltips placed below it) */
	cx = $state(0);
	bottom = $state(0);
	/** the hovered thing's top edge (where a tooltip placed below goes instead when there is no room below it) */
	top = $state(0);
	/** 'left' of the button (the default, for the vertical menu) or 'below' it (set with `data-tip-place="below"`) */
	place = $state('left');
	/** @type {HTMLElement | null} */
	owner = null;
	/** the pointer is over the bubble itself (it holds links to the documentation, so it stays open to be clicked) */
	overBubble = false;
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	timer;

	/** Close the bubble, after a moment if the pointer may be on its way into it. @param {HTMLElement} [from] only if it is this button's */
	close = (from) => {
		clearTimeout(this.timer);
		this.timer = setTimeout(() => {
			if (this.overBubble || (from && this.owner !== from)) return;
			this.owner = null;
			this.text = '';
			this.help = '';
		}, 200);
	};
}

export const menuTip = new MenuTip();

/**
 * Whether a node shows words of its own: any letter in it that is neither hidden (aria-hidden) nor only for screen readers (.sr-only).
 * A node without is an icon: its icon, a picture or a glyph such as § or ×, stands for its tooltip's words.
 * @param {Node} node
 * @returns {boolean}
 */
function hasWords(node) {
	for (const child of node.childNodes) {
		if (child.nodeType === Node.TEXT_NODE && /\p{L}/u.test(child.textContent ?? '')) return true;
		if (child instanceof Element && child.getAttribute('aria-hidden') !== 'true' && !child.classList.contains('sr-only') && hasWords(child)) return true;
	}
	return false;
}

/** whether a labelled node is showing its label, so its tooltip would only repeat it: in the text-based menu symbolism every
 * label shows, in the both symbolism only those of menu items and column headings
 * @param {HTMLElement} node */
const labelShowing = (node) => {
	const symbolism = document.documentElement.dataset.symbolism;
	return symbolism === 'text' || (symbolism === 'both' && node.dataset.labelled === 'menu');
};

/**
 * Svelte action: show `text` as this element's tooltip while it is hovered.
 * An icon with a tooltip (one showing no words of its own) also carries `text` as its label, which app.css shows or hides by
 * the menu symbolism (Settings > Appearance): iconographic shows the icon, text-based the label, both the icon then the
 * label, though only in a menu or a row of column headings (an ancestor marked `data-menu`). The menu symbolism toggle
 * itself and the Xs that close or clear things (marked `data-symbolism-keep`) are never labelled: they keep their symbols.
 * @param {HTMLElement} node
 * @param {string} text
 */
export function tip(node, text) {
	/** @type {HTMLSpanElement | null} */
	let label = null;
	/** @type {HTMLSpanElement | null} */
	let sep = null;
	if (node.tagName !== 'INPUT' && !node.closest('[data-symbolism-keep]') && !hasWords(node)) {
		label = document.createElement('span');
		label.className = 'menu-label';
		label.textContent = text;
		node.append(label);
		// in a menu, also the separator app.css shows (and draws) before an item that follows another, in the text-based symbolism
		if (node.closest('[data-menu]')) {
			sep = document.createElement('span');
			sep.className = 'menu-sep';
			sep.setAttribute('aria-hidden', 'true');
			node.prepend(sep);
		}
		// a data attribute, not a class: Svelte rewrites the class whenever it changes (a tab chosen), which would drop it
		node.dataset.labelled = node.closest('[data-menu]') ? 'menu' : 'any';
	}

	/** @param {PointerEvent} e */
	function show(e) {
		// a button whose pop-out is open has its tooltip closed, so it does not cover the pop-out; a labelled menu item needs none
		if (node.getAttribute('aria-expanded') === 'true' || (label && labelShowing(node))) return hide();
		clearTimeout(menuTip.timer);
		menuTip.owner = node;
		menuTip.text = text;
		menuTip.help = node.dataset.tipHelp ?? '';
		menuTip.x = node.getBoundingClientRect().left;
		menuTip.y = e.clientY;
		const box = node.getBoundingClientRect();
		menuTip.cx = box.left + box.width / 2;
		menuTip.bottom = box.bottom;
		menuTip.top = box.top;
		menuTip.place = node.dataset.tipPlace === 'below' ? 'below' : 'left';
	}
	function hide() {
		if (menuTip.owner !== node) return;
		menuTip.owner = null;
		menuTip.text = '';
		menuTip.help = '';
		menuTip.overBubble = false;
	}
	/** leaving the button: the bubble waits a moment, in case the pointer is going to a keyword in it */
	function leave() {
		if (menuTip.owner === node) menuTip.close(node);
	}
	node.addEventListener('pointerenter', show);
	node.addEventListener('pointermove', show);
	node.addEventListener('pointerleave', leave);
	if (node.hasAttribute('aria-haspopup')) node.addEventListener('click', hide); // opening a pop-out closes the tooltip at once
	return {
		/** @param {string} next */
		update(next) {
			text = next;
			if (label && next) label.textContent = next; // an emptied tooltip (a pop-out open) keeps its label
			if (menuTip.owner === node) menuTip.text = next;
		},
		destroy() {
			hide();
			label?.remove();
			sep?.remove();
			delete node.dataset.labelled;
			node.removeEventListener('pointerenter', show);
			node.removeEventListener('pointermove', show);
			node.removeEventListener('pointerleave', leave);
			node.removeEventListener('click', hide);
		}
	};
}
