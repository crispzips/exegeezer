<script>
	import { choices, isNarrowed } from '#lib/listView.js';

	/**
	 * The search box and filters above a list, with how many of its rows show.
	 *
	 * @type {{
	 *   rows: any[], shown: number, spec: import('#lib/listView.js').ListSpec<any>,
	 *   view: import('#lib/listView.js').ListView, one: string, many: string, search: string,
	 *   onback?: (tab: string) => void, side?: boolean
	 * }}
	 * (`one` and `many` name a row and rows; `search` says what the box looks in; `onback` leads back to the tab whose
	 * count narrowed the list; with `side`, the filters are left out, being in a menu at the side: see SideFilters)
	 */
	let { rows, shown, spec, view = $bindable(), one, many, search, onback, side = false } = $props();

	const narrowed = $derived(isNarrowed(view));
	const set = (/** @type {string} */ key, /** @type {string} */ value) => (view.filters[key] = value);
	function clear() {
		view.query = '';
		view.filters = {};
		view.from = '';
	}
</script>

<div class="mb-3 flex flex-wrap items-center gap-2 text-sm">
	<input type="search" bind:value={view.query} aria-label={search} placeholder="{search}…" class="basis-full rounded-md px-2 py-1" />
	{#each side ? [] : spec.filters as filter (filter.key)}
		{#if filter.kind === 'range' || filter.kind === 'dates'}
			{@const dates = filter.kind === 'dates'}
			<div class="flex flex-wrap items-center gap-2" role="group" aria-label={filter.label}>
				<span class="text-grey3">{filter.label}</span>
				<input type={dates ? 'date' : 'number'} min={dates ? undefined : 0} value={view.filters[`${filter.key}.min`] ?? ''} oninput={(e) => set(`${filter.key}.min`, e.currentTarget.value)} aria-label="{filter.label}: {dates ? 'from' : 'fewest'}" placeholder={dates ? undefined : 'Min'} class="rounded-md px-2 py-1 {dates ? 'w-36' : 'w-18'}" />
				<span class="text-grey3">–</span>
				<input type={dates ? 'date' : 'number'} min={dates ? undefined : 0} value={view.filters[`${filter.key}.max`] ?? ''} oninput={(e) => set(`${filter.key}.max`, e.currentTarget.value)} aria-label="{filter.label}: {dates ? 'to' : 'most'}" placeholder={dates ? undefined : 'Max'} class="rounded-md px-2 py-1 {dates ? 'w-36' : 'w-18'}" />
			</div>
		{:else}
			<!-- (named beside it, so that "Yes" still says what it is yes to) -->
			<label class="flex items-center gap-2">
				<span class="text-grey3">{filter.label}</span>
				<select value={view.filters[filter.key] ?? ''} onchange={(e) => set(filter.key, e.currentTarget.value)} class="max-w-56 rounded-md px-2 py-1">
					<option value="">Any</option>
					{#each choices(rows, filter) as c (c.value)}<option value={c.value}>{c.name}</option>{/each}
				</select>
			</label>
		{/if}
	{/each}
</div>
<p class="mb-2 flex min-h-6 flex-wrap items-center gap-2 text-xs text-grey3">
	<span role="status">{narrowed ? `${shown} of ${rows.length}` : rows.length} {rows.length === 1 ? one : many}</span>
	{#if narrowed}
		<button type="button" onclick={clear} class="rounded-md px-2 py-0.5 text-dark hover:bg-taupe2">Clear search and filters</button>
	{/if}
	{#if view.from && onback}
		<button type="button" onclick={() => onback(view.from ?? '')} class="rounded-md px-2 py-0.5 text-dark hover:bg-taupe2">Back to {view.from.toLowerCase()}</button>
	{/if}
</p>
