<script>
	import { Eraser } from '@boxicons/svelte';
	import { choices, dayOf } from '#lib/listView.js';
	import IconButton from '#lib/components/IconButton.svelte';
	import SearchSelect from '#lib/components/SearchSelect.svelte';
	import RangeSlider from '#lib/components/RangeSlider.svelte';

	/**
	 * A list's filters as a vertical menu, for the left of the list (with `side`, ListControls leaves them out). Each is named above its field.
	 *
	 * @type {{ rows: any[], spec: import('#lib/listView.js').ListSpec<any>, view: import('#lib/listView.js').ListView }}
	 */
	let { rows, spec, view = $bindable() } = $props();

	const set = (/** @type {string} */ key, /** @type {string} */ value) => (view.filters[key] = value);
	const anySet = $derived(Object.values(view.filters).some((v) => v !== ''));
	/** a range filter's slider runs from the smallest to the largest number the rows have (none, where no row has one) */
	function bounds(/** @type {{ kind?: string, value: (row: any) => any }} */ filter) {
		const numbers = rows.map((row) => (filter.kind === 'dates' ? days(dayOf(filter.value(row))) : filter.value(row))).filter((n) => Number.isFinite(n));
		return numbers.length ? { min: Math.min(...numbers), max: Math.max(...numbers) } : null;
	}
	/** a day ('2026-12-14') as a number of days, to slide along, and back */
	const days = (/** @type {string} */ day) => (day ? Date.parse(`${day}T00:00:00Z`) / 864e5 : NaN);
	const dayOfNumber = (/** @type {string} */ n) => (n === '' ? '' : new Date(Number(n) * 864e5).toISOString().slice(0, 10));
</script>

{#if spec.filters.length}
	<aside aria-label="Filters" class="flex w-48 shrink-0 flex-col gap-3 text-sm">
		<div class="flex justify-end"><IconButton icon={Eraser} label="Clear filters" disabled={!anySet} onclick={() => { view.filters = {}; view.from = ''; }} /></div>
		{#each spec.filters as filter (filter.key)}
			{#if filter.kind === 'range' || filter.kind === 'dates'}
				{@const dates = filter.kind === 'dates'}
				{@const span = bounds(filter)}
				<!-- (a range no row has a number for is left out) -->
				{#if span}
				<div class="flex flex-col gap-1" role="group" aria-label={filter.label}>
					<span class="text-grey3">{filter.label}</span>
					{#if span && span.max > span.min}
						{#if dates}
							<RangeSlider min={span.min} max={span.max} lo={String(days(view.filters[`${filter.key}.min`] ?? '') || '')} hi={String(days(view.filters[`${filter.key}.max`] ?? '') || '')} label={filter.label} onchange={(a, b) => { set(`${filter.key}.min`, dayOfNumber(a)); set(`${filter.key}.max`, dayOfNumber(b)); }} />
						{:else}
							<RangeSlider min={span.min} max={span.max} lo={view.filters[`${filter.key}.min`] ?? ''} hi={view.filters[`${filter.key}.max`] ?? ''} label={filter.label} onchange={(a, b) => { set(`${filter.key}.min`, a); set(`${filter.key}.max`, b); }} />
						{/if}
					{/if}
					<input type={dates ? 'date' : 'number'} min={dates ? undefined : 0} value={view.filters[`${filter.key}.min`] ?? ''} oninput={(e) => set(`${filter.key}.min`, e.currentTarget.value)} aria-label="{filter.label}: {dates ? 'from' : 'fewest'}" class="w-full rounded-md px-2 py-1" />
					<input type={dates ? 'date' : 'number'} min={dates ? undefined : 0} value={view.filters[`${filter.key}.max`] ?? ''} oninput={(e) => set(`${filter.key}.max`, e.currentTarget.value)} aria-label="{filter.label}: {dates ? 'to' : 'most'}" class="w-full rounded-md px-2 py-1" />
				</div>
				{/if}
			{:else if filter.searchable}
				<div class="flex flex-col gap-1">
					<span class="text-grey3">{filter.label}</span>
					<SearchSelect label={filter.label} options={choices(rows, filter)} value={view.filters[filter.key] ?? ''} onchange={(v) => set(filter.key, v)} />
				</div>
			{:else}
				<label class="flex flex-col gap-1">
					<span class="text-grey3">{filter.label}</span>
					<select value={view.filters[filter.key] ?? ''} onchange={(e) => set(filter.key, e.currentTarget.value)} class="w-full rounded-md px-2 py-1">
						<option value="">Any</option>
						{#each choices(rows, filter) as c (c.value)}<option value={c.value}>{c.name}</option>{/each}
					</select>
				</label>
			{/if}
		{/each}
	</aside>
{/if}
