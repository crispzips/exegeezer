<!-- The sealed status: Boxicons' shield-alt inside its bookmark-alt, where bookmark-plus-alt has a plus sign. Sized like a Boxicons icon. -->
<script>
	import { BookmarkAlt, ShieldAlt } from '@boxicons/svelte';

	/** @type {{ width?: number, height?: number } & import('svelte/elements').SVGAttributes<SVGSVGElement>} */
	let { width = 24, height = width, ...rest } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" {width} {height} {...rest}>
	<BookmarkAlt width={24} height={24} class="text-inherit!" />
	<!-- centred on the bookmark's ribbon, and stroked so that its lines hold up at this size -->
	<g transform="translate(10 10) scale(0.42) translate(-12 -12.5)" stroke="currentColor" stroke-width="0.6">
		<ShieldAlt width={24} height={24} class="text-inherit!" />
	</g>
</svg>
