<script>
	/**
	 * The credit of each global tag set, linked to its licence: shown wherever those tags are.
	 *
	 * @type {{ credits: { attribution: string | null, licenseUrl: string | null }[] }}
	 */
	let { credits } = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the licence links leave the app for an outside site -->
<p class="text-xs text-grey3">
	{#each credits as credit (credit.attribution)}
		{#if credit.attribution}
			<a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer" class="block underline"
				>{credit.attribution}</a
			>
		{/if}
	{/each}
</p>
