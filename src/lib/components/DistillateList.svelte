<script>
	import { TrashX } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { oneLine } from '#lib/utilities/editable.js';
	import { COMMENT_DISTILLATE_HELP, DISTILLATE_MAX, DISTILLATE_PLACEHOLDER, distillateProblem } from '#lib/distillate.js';

	/**
	 * The distillates of one paragraph or section, in the Edit window. Every author of the text can add theirs, as many
	 * as they like (several interpretations). The requester's own are edited where they are shown, each saved as it is
	 * left (or on Enter); emptying one deletes it. Others', and published ones, are shown as they are, with who wrote
	 * them. Distillates are saved at once, apart from the Edit window's Save, which is for the item itself.
	 *
	 * @type {{
	 *   textId: string | null,
	 *   itemId: string,
	 *   kind: 'paragraph' | 'section',
	 *   commentary?: boolean,
	 *   canDistill?: boolean,
	 *   ready?: () => Promise<unknown>
	 * }}
	 */
	let { textId, itemId, kind, commentary = false, canDistill = false, ready = async () => {} } = $props();

	/** @typedef {import('#lib/distillate.js').Distillate} Distillate */

	/** @type {Distillate[]} */
	let list = $state([]);
	/** drafts of the requester's own, by id, while they differ from what is saved */
	/** @type {Record<string, string>} */
	let drafts = $state({});
	let fresh = $state('');
	/** why the last save failed, by id ('new' for the empty field) */
	/** @type {Record<string, string>} */
	let problems = $state({});
	let busy = $state(false);

	const isComment = $derived(commentary && kind === 'paragraph');
	const whose = $derived(isComment ? "A comment's" : undefined);
	const placeholder = $derived(isComment ? DISTILLATE_PLACEHOLDER.comment : DISTILLATE_PLACEHOLDER[kind]);
	const freshWrong = $derived(distillateProblem(fresh, kind, whose));

	$effect(() => {
		const on = textId;
		const id = itemId;
		list = [];
		drafts = {};
		fresh = '';
		problems = {};
		if (!on) return;
		fetch(`/api/texts/${on}/distillates`)
			.then((res) => (res.ok ? res.json() : null))
			.then((answer) => {
				if (on === textId && id === itemId) list = answer?.distillates?.[id] ?? [];
			})
			.catch(() => {});
	});

	/**
	 * @param {'POST' | 'PATCH' | 'DELETE'} method
	 * @param {Record<string, string>} body
	 * @returns {Promise<{ distillate?: Distillate, message?: string, ok: boolean }>}
	 */
	async function call(method, body) {
		busy = true;
		try {
			await ready(); // the item must be saved before it can be distilled
			const res = await fetch(`/api/texts/${textId}/distillates`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
			const answer = await res.json().catch(() => ({}));
			return { ...answer, ok: res.ok, message: res.ok ? undefined : (answer?.message ?? 'Could not save the distillate.') };
		} catch {
			return { ok: false, message: 'Could not save the distillate.' };
		} finally {
			busy = false;
		}
	}

	async function add() {
		const body = fresh.trim();
		if (!body || freshWrong || busy) return;
		const answer = await call('POST', { itemId, body });
		if (!answer.ok || !answer.distillate) return void (problems = { ...problems, new: answer.message ?? '' });
		list = [...list, answer.distillate];
		fresh = '';
		problems = { ...problems, new: '' };
	}

	/** @param {Distillate} d */
	async function commit(d) {
		const draft = drafts[d.id];
		if (draft === undefined || busy) return;
		const body = draft.trim();
		if (body === d.body) return void (drafts = Object.fromEntries(Object.entries(drafts).filter(([k]) => k !== d.id)));
		if (!body) return remove(d);
		if (distillateProblem(body, kind, whose)) return;
		const answer = await call('PATCH', { distillateId: d.id, body });
		if (!answer.ok || !answer.distillate) return void (problems = { ...problems, [d.id]: answer.message ?? '' });
		const saved = answer.distillate;
		list = list.map((x) => (x.id === d.id ? saved : x));
		drafts = Object.fromEntries(Object.entries(drafts).filter(([k]) => k !== d.id));
		problems = { ...problems, [d.id]: '' };
	}

	/** @param {Distillate} d */
	async function remove(d) {
		const answer = await call('DELETE', { distillateId: d.id });
		if (!answer.ok) return void (problems = { ...problems, [d.id]: answer.message ?? '' });
		list = list.filter((x) => x.id !== d.id);
		drafts = Object.fromEntries(Object.entries(drafts).filter(([k]) => k !== d.id));
	}

	/** Enter leaves the field, which saves it; a distillate has no line breaks. @param {KeyboardEvent} e */
	function onKey(e) {
		if (e.key !== 'Enter' || e.isComposing) return;
		e.preventDefault();
		/** @type {HTMLElement} */ (e.currentTarget).blur();
	}
</script>

<div class="flex flex-col gap-2 text-sm">
	<span class="font-medium">Distillates</span>
	{#if isComment}<span class="-mt-1 text-xs text-grey3">{COMMENT_DISTILLATE_HELP}</span>{/if}
	{#each list as d (d.id)}
		{@const wrong = drafts[d.id] !== undefined ? distillateProblem(drafts[d.id], kind, whose) : null}
		<div class="flex flex-col gap-0.5">
			<span class="text-xs text-grey3">{d.author}{d.sealed ? ' · sealed' : d.locked ? ' · published' : ''}</span>
			{#if d.mine && !d.locked}
				<div class="flex items-start gap-1">
					<textarea
						value={drafts[d.id] ?? d.body}
						oninput={(e) => (drafts = { ...drafts, [d.id]: oneLine(e.currentTarget.value) })}
						onblur={() => commit(d)}
						onkeydown={onKey}
						maxlength={DISTILLATE_MAX}
						rows="2"
						aria-label="Your distillate"
						class="flex-1 resize-y rounded-md px-2 py-1.5"
					></textarea>
					<button type="button" aria-label="Delete distillate" use:tip={'Delete'} onclick={() => remove(d)} disabled={busy} class="inline-flex items-center justify-center rounded-full p-1 hover:bg-taupe2"><TrashX width={16} height={16} /></button>
				</div>
			{:else}
				<p class="break-words">{d.body}</p>
			{/if}
			{#if wrong || problems[d.id]}<span class="text-xs text-red">{wrong || problems[d.id]}</span>{/if}
		</div>
	{/each}
	{#if canDistill && textId}
		<textarea
			bind:value={() => fresh, (v) => (fresh = oneLine(v))}
			onblur={add}
			onkeydown={onKey}
			maxlength={DISTILLATE_MAX}
			rows={kind === 'section' ? 3 : 2}
			{placeholder}
			aria-label={list.some((d) => d.mine) ? 'Add another distillate' : 'Add a distillate'}
			class="resize-y rounded-md px-2 py-1.5"
		></textarea>
		{#if freshWrong || problems.new}<span class="text-xs text-red">{freshWrong || problems.new}</span>{/if}
	{:else if !list.length}
		<span class="text-xs text-grey3">None yet.</span>
	{/if}
</div>
