<script>
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { sortOf } from '#lib/listView.js';
	import SortCaret from './SortCaret.svelte';

	/**
	 * A column's heading, which sorts the list by it; again, the other way round. The column sorted by has a caret.
	 *
	 * @type {{
	 *   column: string, label: string, spec: import('#lib/listView.js').ListSpec<any>,
	 *   view: import('#lib/listView.js').ListView, name?: string, Icon?: typeof import('@boxicons/svelte').Signature
	 * }}
	 * (`name` says the column where `label` is only a sign; an `Icon` stands in for the words, and the name becomes its
	 * tooltip)
	 */
	let { column, label, spec, view = $bindable(), name = label, Icon } = $props();

	const by = $derived(sortOf(spec, view));
	const sorted = $derived(by.sort === column);
	function sort() {
		const down = sorted ? !by.down : (spec.sorts[column]?.down ?? false);
		view.sort = column;
		view.down = down;
	}
</script>

<button type="button" onclick={sort} use:tip={Icon || name !== label ? name : ''} data-tip-place="below" aria-label="Sort by {name.toLowerCase()}{sorted ? (by.down ? ' (sorted downwards)' : ' (sorted upwards)') : ''}" class="inline-flex items-center rounded-md py-0.5 whitespace-nowrap hover:bg-taupe2 {sorted ? 'font-semibold text-dark' : ''}">
	{#if Icon}<Icon size="sm" class="text-inherit!" aria-hidden="true" />{:else}{label}{/if}{#if sorted}<SortCaret down={by.down} />{/if}
</button>
