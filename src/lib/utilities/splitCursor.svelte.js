import { caretOffsetIn } from '#lib/utilities/editable.js';

/**
 * Choosing where to split a paragraph: the paragraph (`id`) is shown as its plain text with a big flashing cursor (`at`, a character
 * offset; null until it has been placed). A click in the paragraph places it (`click`); so do the arrow keys, which this listens for on the
 * window while a split is in progress: the first up or left arrow puts it at the beginning, the first down or right arrow at the end; after
 * that left and right move it a character and up and down a line. Escape gives the split up. The paragraph's text must be drawn in an
 * element with `data-split-text` and the cursor, inside it, as `data-split-caret` (see `.split-caret` in app.css).
 */
export class SplitCursor {
	/** the paragraph being split
	 * @type {string | null} */
	id = $state(null);
	/** where the cut would fall (null: not placed yet)
	 * @type {number | null} */
	at = $state(null);
	/** @type {string} */
	#text = '';

	/** @param {string} id @param {string} text the paragraph's text */
	start(id, text) {
		this.cancel();
		this.id = id;
		this.#text = text;
		window.addEventListener('keydown', this.#onKey, true);
	}

	cancel() {
		window.removeEventListener('keydown', this.#onKey, true);
		this.id = null;
		this.at = null;
	}

	/** whether `id` is the paragraph being split @param {string} id */
	is(id) {
		return this.id === id;
	}

	/** whether a cut at the cursor leaves two parts with words in them */
	get ok() {
		return this.at !== null && this.#text.slice(0, this.at).trim() !== '' && this.#text.slice(this.at).trim() !== '';
	}

	/** A click in the paragraph's row (or the bubble): the cursor goes where it landed. @param {MouseEvent & { currentTarget: EventTarget | null }} e */
	click(e) {
		const p = /** @type {HTMLElement | null} */ ((/** @type {HTMLElement} */ (e.currentTarget)).querySelector('[data-split-text]'));
		if (p) this.at = caretOffsetIn(p, e.clientX, e.clientY, this.#text);
	}

	/** @param {KeyboardEvent} e */
	#onKey = (e) => {
		if (!this.id || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return;
		if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			return this.cancel();
		}
		if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
		e.preventDefault();
		e.stopPropagation();
		const end = this.#text.length;
		const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
		if (this.at === null) this.at = back ? 0 : end;
		else if (e.key === 'ArrowLeft') this.at = Math.max(0, this.at - 1);
		else if (e.key === 'ArrowRight') this.at = Math.min(end, this.at + 1);
		else {
			// a line up or down: from the cursor's own place, one line's height away (past the first or last line is the beginning or the end)
			const bar = document.querySelector('[data-split-caret]');
			const p = bar?.closest('[data-split-text]');
			if (!bar || !(p instanceof HTMLElement)) return;
			const c = bar.getBoundingClientRect();
			const box = p.getBoundingClientRect();
			const line = parseFloat(getComputedStyle(p).lineHeight) || c.height;
			const y = c.top + c.height / 2 + (back ? -line : line);
			this.at = y < box.top ? 0 : y > box.bottom ? end : caretOffsetIn(p, c.left, y, this.#text);
		}
		requestAnimationFrame(() => document.querySelector('[data-split-caret]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
	};
}
