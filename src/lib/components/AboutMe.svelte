<script>
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { definitionsOf, isDefinition, renderMarkdown } from '#lib/utilities/renderMarkdown.js';
	import { caretAtEnd } from '#lib/utilities/caretAtEnd.js';

	/**
	 * The user's "about me": Markdown they write (images and code work), or one of their own published, public texts.
	 * It reads as it is shown; clicking it edits it in place, and leaving it saves (Esc leaves without saving).
	 * @type {{ about: { markdown: string, textId: string | null, text: { id: string, title: string, items: { id: string, text: string }[] } | null, choices: { id: string, title: string }[] } }}
	 */
	let { about } = $props();
	let editing = $state(false);
	let busy = $state(false);
	/** why it could not be saved ('' = no trouble) */
	let error = $state('');
	/** 'markdown' (write it here) or 'text' (use a published text) */
	let mode = $state(/** @type {'markdown' | 'text'} */ ('markdown'));
	let markdown = $state('');
	let textId = $state('');
	let preview = $state(false);
	/** @type {HTMLFormElement | undefined} */
	let formEl = $state();

	/** the cursor goes to the field now showing (the form itself when there is none, so it still counts as being edited) */
	async function focusField() {
		await tick();
		const field = formEl?.querySelector('textarea, select');
		if (field instanceof HTMLTextAreaElement) caretAtEnd(field);
		else if (field instanceof HTMLSelectElement) field.focus();
		else formEl?.focus();
	}
	function startEdit() {
		markdown = about.markdown;
		textId = about.textId ?? about.choices[0]?.id ?? '';
		mode = about.textId ? 'text' : 'markdown';
		preview = false;
		error = '';
		editing = true;
		focusField();
	}
	/** switch between writing and choosing a text, or between the Markdown and its preview */
	function view(/** @type {'markdown' | 'text'} */ nextMode, nextPreview = false) {
		mode = nextMode;
		preview = nextPreview;
		focusField();
	}
	/** a click on the shown about edits it, unless it was on a link or the like, or ends a selection of its words */
	function clicked(/** @type {MouseEvent} */ e) {
		if (e.target instanceof Element && e.target.closest('a, button, input, summary, audio, video')) return;
		if (window.getSelection()?.toString()) return;
		startEdit();
	}
	function pressed(/** @type {KeyboardEvent} */ e) {
		if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
		e.preventDefault();
		startEdit();
	}
	function cancel() {
		editing = false;
		error = '';
	}
	/** save what changed, and show the about again */
	async function commit() {
		if (!editing || busy) return;
		if (mode === 'text' && !about.choices.length) mode = 'markdown'; // nothing to choose: keep what was written
		const same = markdown.trim() === about.markdown.trim() && (mode === 'text' ? textId === about.textId : !about.textId);
		if (same) return cancel();
		await tick(); // the form posts its hidden fields, which must have caught up first
		formEl?.requestSubmit();
	}
	/** leaving the whole field saves it; moving between its parts does not */
	function left() {
		// (after the focus has settled: a part that was just swapped for another hands it on)
		setTimeout(() => {
			if (formEl && !formEl.contains(document.activeElement)) commit();
		});
	}
	function keys(/** @type {KeyboardEvent} */ e) {
		if (e.key === 'Escape') {
			e.preventDefault();
			cancel();
		} else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			commit();
		}
	}
	const written = $derived(about.markdown.trim());
	const textDefs = $derived(about.text ? definitionsOf(about.text.items) : null);
</script>

<section aria-label="About" class="text-sm">
	<h2 class="mb-2 font-medium text-dark">About</h2>

	{#if editing}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<form
			bind:this={formEl}
			tabindex="-1"
			method="post"
			action="?/updateAbout"
			onfocusout={left}
			onkeydown={keys}
			use:enhance={() => {
				busy = true;
				return async ({ result, update }) => {
					error = result.type === 'failure' ? String(result.data?.aboutMessage ?? 'Could not save.') : '';
					// a save is not applied as a form result, which would pull the cursor out of whatever is being typed in next
					if (result.type === 'success') {
						await invalidateAll();
						editing = false;
					} else await update({ reset: false });
					busy = false;
				};
			}}
			class="flex flex-col gap-3 outline-none"
		>
			<input type="hidden" name="mode" value={mode} />
			<div role="group" aria-label="What your about shows" class="flex gap-1">
				<button type="button" aria-pressed={mode === 'markdown'} onclick={() => view('markdown')} class="rounded-md px-3 py-1 {mode === 'markdown' ? 'bg-taupe3 text-dark' : 'text-grey3 hover:bg-taupe2'}">Write it</button>
				<button type="button" aria-pressed={mode === 'text'} onclick={() => view('text')} class="rounded-md px-3 py-1 {mode === 'text' ? 'bg-taupe3 text-dark' : 'text-grey3 hover:bg-taupe2'}">Use a published text</button>
			</div>

			{#if mode === 'markdown'}
				<input type="hidden" name="about" value={markdown} />
				<div class="flex gap-1 text-xs">
					<button type="button" aria-pressed={!preview} onclick={() => view('markdown')} class="rounded-md px-2 py-0.5 {!preview ? 'bg-taupe2 text-dark' : 'text-grey3 hover:bg-taupe2'}">Markdown</button>
					<button type="button" aria-pressed={preview} onclick={() => view('markdown', true)} class="rounded-md px-2 py-0.5 {preview ? 'bg-taupe2 text-dark' : 'text-grey3 hover:bg-taupe2'}">Preview</button>
				</div>
				{#if preview}
					<div class="md min-h-24 rounded-md px-2 py-1">{#if markdown.trim()}{@html renderMarkdown(markdown)}{:else}<span class="text-grey3">Nothing yet.</span>{/if}</div>
				{:else}
					<textarea bind:value={markdown} aria-label="About" rows="10" maxlength="50000" placeholder="Write about yourself in Markdown: [links](https://…), ![images](https://…), and ``` code blocks ```." class="rounded-md px-2 py-1 font-mono text-sm"></textarea>
				{/if}
				<p class="text-xs text-grey3">Images are added by web address.</p>
			{:else if about.choices.length}
				<input type="hidden" name="about" value={markdown} />
				<label class="flex flex-col gap-1">
					<span class="text-grey3">One of your published, public texts</span>
					<select name="textId" bind:value={textId} class="rounded-md px-2 py-1">
						{#each about.choices as c (c.id)}<option value={c.id}>{c.title}</option>{/each}
					</select>
				</label>
			{:else}
				<p class="text-grey3">You have no published, public texts yet. A text appears here once its production status is "published" and its visibility is "public".</p>
			{/if}

			{#if error}<p role="alert" class="text-red">{error}</p>{/if}
		</form>
	{:else}
		<div role="button" tabindex="0" aria-label="Edit about" onclick={clicked} onkeydown={pressed} class="cursor-text rounded-md px-2 py-1 hover:bg-taupe2">
			{#if about.text && textDefs}
				<p class="mb-2 text-xs text-grey3">From the published text <a href="/exejeeze?text={about.text.id}" class="underline">{about.text.title}</a></p>
				<div class="md flex flex-col gap-2">
					{#each about.text.items as item (item.id)}
						{#if !isDefinition(item.text)}<div>{@html renderMarkdown(item.text, textDefs, `about-${item.id}`)}</div>{/if}
					{/each}
				</div>
			{:else if written}
				<div class="md flex flex-col gap-2">{@html renderMarkdown(about.markdown)}</div>
			{:else}
				<p class="text-grey3">Nothing here yet.</p>
			{/if}
		</div>
	{/if}
</section>
