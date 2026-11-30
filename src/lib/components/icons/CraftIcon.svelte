<script>
	import { GitBranch, Webhook } from '@boxicons/svelte';

	/**
	 * The two kinds of text, each by its interface: stringing for linear texts (a branch, turned upside down), beading
	 * for non-linear ones.
	 *
	 * @type {{ craft: 'stringing' | 'beading', width?: number, height?: number }}
	 */
	let { craft, width = 24, height = 24 } = $props();
</script>

{#if craft === 'beading'}
	<Webhook {width} {height} />
{:else}
	<span class="inline-flex rotate-180"><GitBranch {width} {height} /></span>
{/if}
