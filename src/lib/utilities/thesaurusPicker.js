import { thesaurus } from '#lib/thesaurus.svelte.js';
import { wordToLookUp } from './thesaurusWord.js';

/** how long typing must pause before the word is looked up */
const PAUSE_MS = 250;

/**
 * Thesaurus mode for a plain-text editor (`editable`): after a pause in typing, the word before the caret (see `wordToLookUp`) is looked up
 * and up to five synonyms show under it, numbered; the digit key of a number puts that synonym in the word's place (as with a pinyin keyboard).
 * Nothing shows when there are none, so the editor looks as if the mode were off. Does nothing while the mode is off.
 * @param {HTMLElement} node
 */
export function thesaurusPicker(node) {
	/** @type {{ word: string, start: number, end: number } | null} */
	let current = null;
	/** the word just put in a word's place, not to be looked up again @type {{ start: number, word: string } | null} */
	let placed = null;
	/** @type {string[]} */
	let options = [];
	/** @type {HTMLElement | null} */
	let popup = null;
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let timer;
	/** @type {AbortController | undefined} */
	let asking;

	/** the caret's offset in the text, when it is a caret (not a selection) in the editor */
	function caretOffset() {
		const sel = getSelection();
		if (!sel?.rangeCount || !sel.isCollapsed || !node.contains(sel.anchorNode)) return -1;
		const r = document.createRange();
		r.selectNodeContents(node);
		r.setEnd(sel.anchorNode, sel.anchorOffset);
		return r.toString().length;
	}

	/** a range over characters `start` to `end` of the text @param {number} start @param {number} end */
	function rangeOf(start, end) {
		const range = document.createRange();
		const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
		let at = 0;
		let set = false;
		for (let t = walker.nextNode(); t; t = walker.nextNode()) {
			const len = /** @type {Text} */ (t).length;
			if (!set && start <= at + len) {
				range.setStart(t, start - at);
				set = true;
			}
			if (set && end <= at + len) {
				range.setEnd(t, end - at);
				return range;
			}
			at += len;
		}
		return null;
	}

	function hide() {
		clearTimeout(timer);
		asking?.abort();
		popup?.remove();
		popup = null;
		options = [];
	}

	/** the options, under the word */
	function show() {
		popup?.remove();
		const where = current && rangeOf(current.start, current.end)?.getBoundingClientRect();
		if (!where || !options.length) return;
		popup = document.createElement('div');
		popup.className = 'raised fixed z-50 flex gap-3 rounded-md px-2 py-1 text-sm text-dark shadow';
		popup.setAttribute('role', 'listbox');
		popup.addEventListener('mousedown', (e) => e.preventDefault()); // clicking an option must not take the focus from the text
		options.forEach((option, i) => {
			const item = document.createElement('button');
			item.type = 'button';
			item.className = 'cursor-pointer whitespace-nowrap hover:underline';
			item.setAttribute('role', 'option');
			const n = document.createElement('span');
			n.className = 'mr-1 font-semibold text-accent';
			n.textContent = String(i + 1);
			item.append(n, option);
			item.addEventListener('click', () => choose(i));
			popup?.append(item);
		});
		document.body.append(popup);
		const w = popup.offsetWidth;
		popup.style.left = `${Math.max(4, Math.min(where.left, innerWidth - w - 4))}px`;
		popup.style.top = `${where.bottom + 4}px`;
	}

	/** put option `i` in the word's place @param {number} i */
	function choose(i) {
		const there = current;
		const word = options[i];
		const range = there && word && rangeOf(there.start, there.end);
		if (!range) return;
		placed = { start: there.start, word };
		hide();
		const sel = getSelection();
		sel?.removeAllRanges();
		sel?.addRange(range);
		document.execCommand('insertText', false, word);
	}

	/** the text or the caret has moved: drop the options (they were for the word as it was) and, after a pause, look up the word now before the caret */
	function moved() {
		hide();
		current = null;
		if (!thesaurus.on) return;
		const caret = caretOffset();
		if (caret < 0) return;
		const found = wordToLookUp(node.textContent ?? '', caret);
		if (!found) return;
		if (placed && placed.start === found.start && placed.word === found.word) return; // what was just chosen is not looked up again
		placed = null;
		timer = setTimeout(() => ask(found), PAUSE_MS);
	}

	/** @param {{ word: string, start: number, end: number }} found */
	async function ask(found) {
		asking = new AbortController();
		try {
			const res = await fetch(`/api/thesaurus?word=${encodeURIComponent(found.word)}`, {
				signal: asking.signal
			});
			if (!res.ok) return;
			const { words } = await res.json();
			const now = wordToLookUp(node.textContent ?? '', caretOffset());
			if (!now || now.word !== found.word || now.start !== found.start) return; // the typing has gone on
			current = found;
			options = words;
			show();
		} catch {
			// no answer (aborted, offline): nothing is offered
		}
	}

	/** @param {KeyboardEvent} e */
	function onkeydown(e) {
		if (!popup || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || !/^[1-9]$/.test(e.key))
			return;
		const i = Number(e.key) - 1;
		if (i >= options.length) return;
		e.preventDefault();
		choose(i);
	}

	/** the caret moved off the word (a click or an arrow key): its options no longer apply */
	const onselect = () => {
		if (popup && caretOffset() !== current?.end) hide();
	};
	node.addEventListener('input', moved);
	node.addEventListener('keydown', onkeydown);
	node.addEventListener('blur', hide);
	document.addEventListener('selectionchange', onselect);
	return {
		destroy() {
			hide();
			node.removeEventListener('input', moved);
			node.removeEventListener('keydown', onkeydown);
			node.removeEventListener('blur', hide);
			document.removeEventListener('selectionchange', onselect);
		}
	};
}
