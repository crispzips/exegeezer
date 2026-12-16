import { reference } from '#lib/reference.svelte.js';
import { definitionOf, synonymsOf } from './lookUp.js';
import { wordToLookUp } from './thesaurusWord.js';
import { lastCompletedWord, nearestWord, wordAt } from './words.js';

/** how long typing must pause before the word is looked up */
const PAUSE_MS = 250;

/**
 * The thesaurus and dictionary submodes while words are typed (in a paragraph, a title or a comment).
 * Thesaurus: after a pause, the word before the caret (see `wordToLookUp`) is looked up and up to five synonyms show under it, numbered;
 * the digit key of a number, or a click, puts that synonym in the word's place (as with a pinyin keyboard).
 * Dictionary: the definition of the word last completed shows under it, until the next is completed. It looks up only the words the
 * thesaurus does (see `wordToLookUp`): after any other, the last definition stays.
 * Nothing shows when there is nothing found, or with neither submode on.
 * A click on a word, any word, looks it up too (and says so when there is nothing): in the editor, or on the text that a click turns
 * into the editor, which reaches here as a `wordlookup` event (see WordReference).
 * @param {HTMLElement} node
 */
export function writingReference(node) {

	/** @type {{ word: string, start: number, end: number, clicked?: boolean } | null} */
	let current = null;
	/** the caret's offset when the synonyms showed: it moving puts them away */
	let shownAt = -1;
	/** the word just put in a word's place, not to be looked up again @type {{ start: number, word: string } | null} */
	let placed = null;
	/** @type {string[]} */
	let options = [];
	/** the word whose definition shows, or is being asked for @type {{ word: string, start: number, end: number } | null} */
	let shown = null;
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
		shown = null;
	}

	/** an empty popup @param {string} classes @param {string} role */
	function newPopup(classes, role) {
		popup?.remove();
		popup = document.createElement('div');
		popup.className = `raised fixed z-[60] rounded-md px-2 py-1 text-sm text-dark shadow ${classes}`;
		popup.setAttribute('role', role);
		popup.setAttribute('data-word-popup', '');
		popup.addEventListener('mousedown', (e) => e.preventDefault()); // a click on it must not take the focus from the text
		return popup;
	}

	/** show the popup under a word @param {DOMRect} where */
	function place(where) {
		if (!popup) return;
		document.body.append(popup);
		popup.style.left = `${Math.max(4, Math.min(where.left, innerWidth - popup.offsetWidth - 4))}px`;
		popup.style.top = `${where.bottom + 4}px`;
	}

	/** the options, under the word */
	function show() {
		popup?.remove();
		const where = current && rangeOf(current.start, current.end)?.getBoundingClientRect();
		if (!where || !current) return;
		if (!options.length) {
			if (current.clicked) {
				newPopup('text-grey3', 'tooltip').textContent = 'No synonyms found.';
				place(where);
			}
			return;
		}
		newPopup('flex gap-3', 'listbox');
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
		place(where);
	}

	/** ask for the definition of the word just completed, and show it under the word */
	async function define() {
		const text = node.textContent ?? '';
		const done = lastCompletedWord(text, caretOffset());
		const found = done && wordToLookUp(text, done.end); // only the words the thesaurus looks up
		if (!found || (shown && shown.word === found.word && shown.start === found.start)) return;
		await lookUpDefinition(found, false);
	}

	/** @param {{ word: string, start: number, end: number }} found @param {boolean} clicked say so when there is none */
	async function lookUpDefinition(found, clicked) {
		hide();
		shown = found;
		asking = new AbortController();
		try {
			const entry = await definitionOf(found.word, asking.signal);
			const where = rangeOf(found.start, found.end)?.getBoundingClientRect();
			if (!where || shown !== found) return;
			if (!entry) {
				if (clicked) {
					newPopup('text-grey3', 'tooltip').textContent = 'No definition found.';
					place(where);
				}
				return;
			}
			const card = newPopup('w-80 max-w-[90vw]', 'tooltip');
			const head = document.createElement('p');
			head.className = 'font-bold';
			head.textContent = entry.word;
			card.append(head);
			for (const [pos, gloss] of entry.senses) {
				const line = document.createElement('p');
				const part = document.createElement('span');
				part.className = 'mr-1 text-grey3';
				part.textContent = pos;
				line.append(part, gloss);
				card.append(line);
			}
			place(where);
		} catch {
			// no answer (aborted, offline): nothing is shown
		}
	}

	/** put option `i` in the word's place @param {number} i */
	function choose(i) {
		const there = current;
		let word = options[i];
		if (there && word && /^\p{Lu}/u.test((node.textContent ?? '').slice(there.start))) word = word[0].toUpperCase() + word.slice(1);
		const range = there && word && rangeOf(there.start, there.end);
		if (!range) return;
		placed = { start: there.start, word };
		hide();
		current = null;
		const sel = getSelection();
		sel?.removeAllRanges();
		sel?.addRange(range);
		document.execCommand('insertText', false, word);
	}

	/** the text or the caret has moved: drop the options (they were for the word as it was) and, after a pause, look up the word now before the caret */
	function moved() {
		if (reference.sub === 'dictionary') return void define(); // (the definition stays while the next word is typed)
		hide();
		current = null;
		if (reference.sub !== 'thesaurus') return;
		const caret = caretOffset();
		if (caret < 0) return;
		const found = wordToLookUp(node.textContent ?? '', caret);
		if (!found) return;
		if (placed && placed.start === found.start && placed.word === found.word) return; // what was just chosen is not looked up again
		placed = null;
		timer = setTimeout(() => ask(found), PAUSE_MS);
	}

	/** @param {{ word: string, start: number, end: number, clicked?: boolean }} found */
	async function ask(found) {
		asking = new AbortController();
		try {
			const words = await synonymsOf(found.word, asking.signal);
			// the typing has gone on, or the word has gone
			if ((node.textContent ?? '').slice(found.start, found.end).toLowerCase().replaceAll('’', "'") !== found.word) return;
			if (!found.clicked && wordToLookUp(node.textContent ?? '', caretOffset())?.start !== found.start) return;
			current = found;
			shownAt = caretOffset();
			options = words;
			show();
		} catch {
			// no answer (aborted, offline): nothing is offered
		}
	}

	/** a word that was clicked: whatever it is, it is looked up @param {{ word: string, start: number, end: number }} found */
	function clicked(found) {
		if (reference.sub === 'dictionary') return void lookUpDefinition(found, true);
		if (reference.sub !== 'thesaurus') return;
		hide();
		current = null;
		ask({ ...found, clicked: true });
	}

	/** @param {MouseEvent} e */
	function onclick(e) {
		if (getSelection()?.type === 'Range') return;
		const caret = caretOffset();
		if (caret < 0) return;
		const text = node.textContent ?? '';
		// the caret lands on the nearer side of a letter; and the click must be on the word, not beside the line
		for (const i of [caret, caret - 1]) {
			const found = wordAt(text, i);
			const on = found && [...(rangeOf(found.start, found.end)?.getClientRects() ?? [])].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
			if (found && on) return clicked(found);
		}
		hide(); // a click off any word puts away what showed
	}

	/** @param {Event} e */
	function onwordlookup(e) {
		const { word } = /** @type {CustomEvent<{ word: string }>} */ (e).detail;
		const found = nearestWord(node.textContent ?? '', word, Math.max(0, caretOffset()));
		if (found) clicked(found);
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
		if (popup && current && caretOffset() !== shownAt) hide();
	};
	node.addEventListener('input', moved);
	node.addEventListener('click', onclick);
	node.addEventListener('wordlookup', onwordlookup);
	node.addEventListener('keydown', onkeydown);
	node.addEventListener('blur', hide);
	document.addEventListener('selectionchange', onselect);
	return {
		destroy() {
			hide();
			node.removeEventListener('input', moved);
			node.removeEventListener('click', onclick);
			node.removeEventListener('wordlookup', onwordlookup);
			node.removeEventListener('keydown', onkeydown);
			node.removeEventListener('blur', hide);
			document.removeEventListener('selectionchange', onselect);
		}
	};
}
