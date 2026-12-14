<script>
	import ListControls from './ListControls.svelte';
	import SideFilters from './SideFilters.svelte';
	import SortHeading from './SortHeading.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import { listed, pageRows, viewKey } from '#lib/listView.js';

	/**
	 * A table that can be searched, filtered and sorted by its columns, with a caret on the one it is sorted by. `columns` heads it, in order: a column whose
	 * `key` has a sort in `spec` sorts by it, and may then show an `Icon` in place of its `label`. `row` draws a row's cells, one for each column. With `onselect`, clicking
	 * a row runs it (a row should also hold a button that does, for the keyboard). `none` is said of an empty table.
	 *
	 * @type {{
	 *   rows: any[], spec: import('#lib/listView.js').ListSpec<any>, view: import('#lib/listView.js').ListView,
	 *   columns: { key: string, label: string, end?: boolean, Icon?: typeof import('@boxicons/svelte').Signature }[], cols: string, width: string, key: (row: any) => string,
	 *   row: import('svelte').Snippet<[any]>, one: string, many: string, search: string, none: string,
	 *   pageSize?: number, side?: boolean, onselect?: (row: any) => void, after?: import('svelte').Snippet<[any[]]>, onback?: (tab: string) => void
	 * }}
	 * (`cols` is the grid's columns, `width` the narrowest the table gets before it scrolls sideways; `after` is drawn
	 * under it, told the rows that show)
	 */
	let { rows, spec, view = $bindable(), columns, cols, width, key, row, one, many, search, none, onselect, after, onback, pageSize, side = false } = $props();

	const shown = $derived(listed(rows, spec, view));
	/** with `pageSize`, the table shows its rows a page at a time */
	let page = $state(0);
	const onPage = $derived(pageRows(shown, page, pageSize));
</script>

{#if rows.length}
<!-- with `side`, the filters are a vertical menu at the left of the search box and the table -->
<div class="flex gap-5">
	{#if side}<SideFilters {rows} {spec} bind:view />{/if}
	<div class="min-w-0 flex-1">
	<ListControls {rows} shown={shown.length} {spec} bind:view {one} {many} {search} {onback} {side} />
	<!-- a narrow window scrolls the table sideways -->
	<div class="overflow-x-auto">
		<div style:min-width={width}>
			<div style:grid-template-columns={cols} data-menu="row" class="grid items-center gap-x-3 [--label-size:var(--text-xs)] border-b border-taupe3 px-1 pb-1 text-xs text-grey3">
				{#each columns as column (column.key)}
					<span class="flex {column.end ? 'justify-end' : 'justify-start'}">
						{#if spec.sorts[column.key]}
							<SortHeading column={column.key} label={column.label} Icon={column.Icon} {spec} bind:view />
						{:else}
							{column.label}
						{/if}
					</span>
				{/each}
			</div>
			<ul class="divide-y divide-taupe3 text-sm">
				{#each onPage as item (key(item))}
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
					<li onclick={onselect && (() => onselect(item))} style:grid-template-columns={cols} class="grid min-h-12 items-center gap-x-3 rounded-md px-1 py-1 {onselect ? 'cursor-pointer hover:bg-taupe2' : ''}">
						{@render row(item)}
					</li>
				{/each}
			</ul>
		</div>
	</div>
	{#if pageSize}<Pager total={shown.length} size={pageSize} bind:page resetKey={viewKey(view)} />{/if}
	{#if !shown.length}<p class="px-1 py-3 text-sm text-grey3">We are sorry: no {many} match.</p>{/if}
	{@render after?.(shown)}
	</div>
</div>
{:else}
	<p class="text-sm text-grey3">{none}</p>
{/if}
