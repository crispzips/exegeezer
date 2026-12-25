<!-- A character as a circle: their picture if one is set (and loads), otherwise their initials on their colour, which also rings the picture. -->
<script>
	/** @type {{ look: import('#lib/utilities/characterLooks.js').Look, size?: number }} */
	let { look, size = 40 } = $props();
	/** the address of a picture that would not load */
	let failed = $state('');
</script>

<span class="flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold" style="width: {size}px; height: {size}px; font-size: {Math.round(size * 0.3)}px; background: {look.background}; color: {look.ink}">
	{#if look.image && look.image !== failed}
		<img src={look.image} alt="" referrerpolicy="no-referrer" onerror={() => (failed = look.image ?? '')} class="rounded-full object-cover" style="width: {size - 6}px; height: {size - 6}px" />
	{:else}{look.initials}{/if}
</span>
