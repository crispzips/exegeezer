<!-- The manuscript status: Boxicons' signature, small, inside its scroll. Sized like a Boxicons icon. -->
<script>
	import { Scroll, Signature } from '@boxicons/svelte';

	/** @type {{ width?: number, height?: number } & import('svelte/elements').SVGAttributes<SVGSVGElement>} */
	let { width = 24, height = width, ...rest } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" {width} {height} {...rest}>
	<Scroll width={24} height={24} class="text-inherit!" />
	<!-- centred on the scroll's page, and stroked so that its lines hold up at this size -->
	<g transform="translate(13 10) scale(0.4) translate(-12 -12)" stroke="currentColor" stroke-width="0.8">
		<Signature width={24} height={24} class="text-inherit!" />
	</g>
</svg>
