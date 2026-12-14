<!-- The pages of a long list: previous and next, and which rows show. Draws nothing while everything fits on one page.
     `page` counts from 0 and is bound; it goes back to the first page whenever `resetKey` changes (the list was searched, filtered or sorted again),
     and is held to the last page if the list shrinks. Slice the rows with `pageRows`. -->
<script>
	import { ChevronLeft, ChevronRight } from '@boxicons/svelte';
	import IconButton from '#lib/components/IconButton.svelte';

	/** @type {{ total: number, size: number, page: number, resetKey?: string }} */
	let { total, size, page = $bindable(0), resetKey = '' } = $props();

	const last = $derived(Math.max(0, Math.ceil(total / size) - 1));
	$effect(() => {
		resetKey;
		page = 0;
	});
	$effect(() => {
		if (page > last) page = last;
	});
</script>

{#if total > size}
	<nav aria-label="Pages" class="flex items-center justify-center gap-2 py-3 text-sm text-grey3">
		<IconButton icon={ChevronLeft} label="Previous page" disabled={page <= 0} onclick={() => (page -= 1)} />
		<span aria-live="polite">{page * size + 1}–{Math.min(total, (page + 1) * size)} of {total}</span>
		<IconButton icon={ChevronRight} label="Next page" disabled={page >= last} onclick={() => (page += 1)} />
	</nav>
{/if}
