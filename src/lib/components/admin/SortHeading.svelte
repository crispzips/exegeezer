<script>
	/**
	 * A column's heading, which sorts the list by it; again, the other way round.
	 *
	 * @type {{
	 *   column: string, label: string, view: import('#lib/listView.js').ListView, down?: boolean, name?: string
	 * }}
	 * (`down`: the first click sorts downwards; `name` says the column where `label` is only a sign)
	 */
	let { column, label, view = $bindable(), down = false, name = label } = $props();

	const sorted = $derived(view.sort === column);
	function sort() {
		if (view.sort === column) view.down = !view.down;
		else {
			view.sort = column;
			view.down = down;
		}
	}
</script>

<button type="button" onclick={sort} aria-label="Sort by {name.toLowerCase()}{sorted ? (view.down ? ' (sorted downwards)' : ' (sorted upwards)') : ''}" class="rounded-md py-0.5 whitespace-nowrap hover:bg-taupe2 {sorted ? 'font-semibold text-dark' : ''}">
	{label}{#if sorted}<span aria-hidden="true" class="ml-0.5 text-[0.6rem]">{view.down ? '▼' : '▲'}</span>{/if}
</button>
