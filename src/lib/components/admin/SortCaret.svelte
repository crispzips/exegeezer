<!-- The mark beside the heading of the column a table is sorted by: it points up for upwards, down for downwards. -->
<script>
	import { CaretUp, CaretDown } from '@boxicons/svelte';

	/** @type {{ down: boolean }} */
	let { down } = $props();
	const Caret = $derived(down ? CaretDown : CaretUp);
</script>

<Caret size="xs" class="shrink-0 text-inherit!" aria-hidden="true" />
