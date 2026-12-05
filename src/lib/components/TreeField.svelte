<!-- One editable field of a paragraph or section in Tree view's paragraph viewer (writing mode): it reads as its value;
     clicking it edits it in place, and leaving it saves (Escape leaves it as it was). -->
<script>
	import { tick } from 'svelte';
	import { noLineBreaks } from '#lib/utilities/editable.js';

	/**
	 * @type {{
	 *   label: string,
	 *   value: string,
	 *   onsave: (value: string) => void,
	 *   multiline?: boolean,
	 *   oneLine?: boolean,
	 *   maxlength?: number,
	 *   placeholder?: string,
	 *   inputmode?: 'numeric' | 'decimal',
	 *   error?: string,
	 *   size?: string,
	 *   shown?: import('svelte').Snippet
	 * }}
	 * `multiline`: a textarea (several lines of display); `oneLine`: a textarea whose line breaks become spaces (a paragraph's
	 * body); `shown`: how the value reads when not being edited (default: as plain text).
	 */
	let { label, value, onsave, multiline = false, oneLine = false, maxlength, placeholder = 'None', inputmode, error = '', size = 'text-sm', shown } = $props();

	let editing = $state(false);
	let draft = $state('');
	/** @type {HTMLInputElement | HTMLTextAreaElement | undefined} */
	let field = $state();

	async function start() {
		draft = value;
		editing = true;
		await tick();
		field?.focus();
		if (field instanceof HTMLTextAreaElement) fit();
		field?.setSelectionRange(draft.length, draft.length);
	}
	function finish(/** @type {boolean} */ commit) {
		if (!editing) return;
		editing = false;
		if (commit && draft !== value) onsave(draft);
	}
	function keys(/** @type {KeyboardEvent} */ e) {
		e.stopPropagation(); // the text's own undo and shortcuts stay out of the field
		if (e.key === 'Escape') {
			e.preventDefault();
			finish(false);
		} else if (e.key === 'Enter' && (!(multiline || oneLine) || e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			finish(true);
		}
	}
	/** a textarea grows with what is in it */
	function fit() {
		if (!(field instanceof HTMLTextAreaElement)) return;
		field.style.height = 'auto';
		field.style.height = `${field.scrollHeight + 2}px`;
	}
	function pressed(/** @type {KeyboardEvent} */ e) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		start();
	}
	/** a click on a link in the shown value follows it rather than editing */
	function clicked(/** @type {MouseEvent} */ e) {
		if (e.target instanceof Element && e.target.closest('a')) return;
		if (window.getSelection()?.toString()) return;
		start();
	}
</script>

<div class="flex flex-col gap-0.5">
	<span class="text-xs text-grey3">{label}</span>
	{#if editing}
		{#if multiline || oneLine}
			{#if oneLine}
				<textarea bind:this={field} bind:value={draft} use:noLineBreaks oninput={fit} onkeydown={keys} onblur={() => finish(true)} aria-label={label} {maxlength} rows="1" class="w-full resize-none rounded-md px-1.5 py-1 leading-relaxed {size}"></textarea>
			{:else}
				<textarea bind:this={field} bind:value={draft} oninput={fit} onkeydown={keys} onblur={() => finish(true)} aria-label={label} {maxlength} rows="1" class="w-full resize-none rounded-md px-1.5 py-1 leading-relaxed {size}"></textarea>
			{/if}
		{:else}
			<input bind:this={field} bind:value={draft} type="text" {inputmode} onkeydown={keys} onblur={() => finish(true)} aria-label={label} {maxlength} class="w-full rounded-md px-1.5 py-1 {size}" />
		{/if}
	{:else}
		<div role="button" tabindex="0" onclick={clicked} onkeydown={pressed} aria-label="Edit {label.toLowerCase()}" class="-mx-1.5 cursor-text rounded-md px-1.5 py-1 hover:bg-taupe2 {size} {value ? '' : 'text-grey3 italic'}">
			{#if value && shown}{@render shown()}{:else}<span class="whitespace-pre-wrap">{value || placeholder}</span>{/if}
		</div>
	{/if}
	{#if error}<span class="text-xs text-red">{error}</span>{/if}
</div>
