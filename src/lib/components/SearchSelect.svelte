<script>
	import { matchForm, cleanTagName } from '#lib/tagNames.js';
	import { ChevronDown } from '@boxicons/svelte';

	/**
	 * A dropdown that is searched by typing, for a long list of options. Typing narrows what the list offers; choosing an option runs `onchange` with its value
	 * (the `value` shown; '' is no choice: "Any"). The list shows `limit` options at most, and says how many more there are.
	 *
	 * @type {{ options: { value: string, name: string }[], value: string, label: string, anyLabel?: string, limit?: number, onchange: (value: string) => void }}
	 */
	let { options, value, label, anyLabel = 'Any', limit = 100, onchange } = $props();

	/** @type {HTMLInputElement | undefined} */
	let input = $state();
	/** @type {HTMLElement | undefined} */
	let pop = $state();
	let open = $state(false);
	let typed = $state('');
	let pos = $state({ top: 0, left: 0, width: 0 });
	/** the option the arrow keys are on (-1: "Any") */
	let at = $state(-1);

	const chosen = $derived(options.find((o) => o.value === value)?.name ?? '');
	const wanted = $derived(matchForm(cleanTagName(typed)));
	const found = $derived(wanted ? options.filter((o) => matchForm(o.name).includes(wanted)) : options);
	const offered = $derived(found.slice(0, limit));

	function show() {
		if (!input || !pop) return;
		const r = input.getBoundingClientRect();
		pos = { top: r.bottom + 4, left: r.left, width: r.width };
		if (!open) pop.showPopover();
	}
	function hide() {
		typed = '';
		at = -1;
		if (open) pop?.hidePopover();
	}
	function pick(/** @type {string} */ v) {
		onchange(v);
		hide();
		input?.blur();
	}
	/** @param {KeyboardEvent} e */
	function key(e) {
		if (e.key === 'ArrowDown') (e.preventDefault(), show(), (at = Math.min(at + 1, offered.length - 1)));
		else if (e.key === 'ArrowUp') (e.preventDefault(), (at = Math.max(at - 1, -1)));
		else if (e.key === 'Enter' && open) (e.preventDefault(), pick(at >= 0 ? offered[at].value : typed && offered.length === 1 ? offered[0].value : value));
		else if (e.key === 'Escape') (hide(), input?.blur());
	}
</script>

<div class="relative">
	<input
		bind:this={input}
		bind:value={typed}
		type="text"
		role="combobox"
		aria-label={label}
		aria-expanded={open}
		aria-autocomplete="list"
		autocomplete="off"
		placeholder={chosen || anyLabel}
		onfocus={show}
		oninput={() => ((at = -1), show())}
		onblur={hide}
		onkeydown={key}
		class="w-full rounded-md px-2 py-1 pr-7 {chosen && !typed ? 'placeholder:text-dark' : ''}"
	/>
	<ChevronDown size="sm" class="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-grey3" aria-hidden="true" />
</div>

<!-- (the options keep the input's focus when pressed, so that it only closes when the pointer leaves for somewhere else) -->
<div
	bind:this={pop}
	popover="manual"
	ontoggle={(e) => (open = e.newState === 'open')}
	role="listbox"
	aria-label={label}
	class="raised m-0 max-h-64 overflow-y-auto rounded-md p-1 text-sm text-dark shadow-lg"
	style="position: fixed; inset: auto; top: {pos.top}px; left: {pos.left}px; width: {pos.width}px"
>
	<button type="button" role="option" aria-selected={value === ''} onmousedown={(e) => e.preventDefault()} onclick={() => pick('')} class="block w-full rounded-md px-2 py-1.5 text-left text-grey3 hover:bg-taupe2 {at === -1 ? 'bg-taupe2' : ''}">{anyLabel}</button>
	{#each offered as o, i (o.value)}
		<button type="button" role="option" aria-selected={o.value === value} onmousedown={(e) => e.preventDefault()} onclick={() => pick(o.value)} class="block w-full rounded-md px-2 py-1.5 text-left hover:bg-taupe2 {at === i || o.value === value ? 'bg-taupe2' : ''}">{o.name}</button>
	{/each}
	{#if found.length > limit}<p class="px-2 py-1.5 text-xs text-grey3">{found.length - limit} more: keep typing to narrow the list.</p>{/if}
	{#if !found.length}<p class="px-2 py-1.5 text-xs text-grey3">No match.</p>{/if}
</div>
