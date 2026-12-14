<!-- One datum in a cell of a table: where the table can be narrowed (`onfilter`), clicking it shows only the rows with that same datum, and
     it shows as a button for the keyboard; otherwise it is only what it holds. `label` names the datum for a screen reader ("Status: draft"). -->
<script>
	/** @type {{ onfilter?: (() => void) | undefined, label: string, class?: string, children: import('svelte').Snippet }} */
	let { onfilter, label, class: classes = '', children } = $props();
</script>

{#if onfilter}
	<button type="button" onclick={(e) => { e.stopPropagation(); onfilter(); }} aria-label="Show only: {label}" class="min-w-0 rounded-md text-left hover:underline hover:underline-offset-2 {classes}">{@render children()}</button>
{:else}
	{@render children()}
{/if}
