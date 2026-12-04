<!-- The mark beside the heading of the column a table is sorted by: it points up for upwards, down for downwards. -->
<script>
	import { CaretUp, CaretDown } from '@boxicons/svelte';

	/** @type {{ down: boolean }} */
	let { down } = $props();
	const Caret = $derived(down ? CaretDown : CaretUp);
</script>

<!-- kept beside a labelled heading's words; in the text-based menu symbolism the caret gives way to an arrow written as text -->
<span data-keep class="inline-flex shrink-0 items-center" aria-hidden="true"><Caret size="xs" class="shrink-0 text-inherit!" /><span class="symbol-text">{down ? '↓' : '↑'}</span></span>
