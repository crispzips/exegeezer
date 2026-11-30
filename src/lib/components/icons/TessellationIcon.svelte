<script>
	import { Triangle, Square, Hexagon } from '@boxicons/svelte';

	/**
	 * A tessellation, shown by its polygon.
	 *
	 * @type {{ tessellation: import('#lib/tiling.js').Tessellation, width?: number, height?: number }}
	 */
	let { tessellation, width = 24, height = 24 } = $props();
	const Icon = $derived(tessellation === 'triadic' ? Triangle : tessellation === 'tetradic' ? Square : Hexagon);
</script>

<Icon {width} {height} />
