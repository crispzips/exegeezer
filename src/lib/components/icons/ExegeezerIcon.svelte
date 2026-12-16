<script>
	import { ColorWheel, CircleOuterDashedCircle } from '@boxicons/svelte';

	/**
	 * The exegeezer: an old man's face, for The Exegeezer's account (not the app's logo, which is LogoIcon). His eyes are
	 * Boxicons' color wheel and dashed circle; his moustache is the left half of its curly bracket, turned point up.
	 *
	 * @type {{ width?: number, height?: number }}
	 */
	let { width = 24, height = 24 } = $props();
</script>

<!-- the view starts a little below nought so that the face sits in the middle -->
<svg {width} {height} viewBox="0 1.15 24 24" fill="currentColor" aria-hidden="true">
	<ColorWheel x="-0.11" y="1.64" width="12.72" height="12.72" />
	<CircleOuterDashedCircle x="11.39" y="1.64" width="12.72" height="12.72" />
	<path
		transform="translate(12 20) rotate(90) scale(0.9) translate(-6 -12)"
		d="M4 8c0 2.8-1.68 2.99-2.01 3v2c.1 0 2.01.03 2.01 3 0 4.74 3.27 6 5 6h1v-2h-.99C8.7 20 6 19.83 6 16c0-1.99-.67-3.25-1.5-4C5.34 11.25 6 9.99 6 8c0-3.83 2.7-3.99 3-4h1V2H9C7.27 2 4 3.26 4 8"
	/>
</svg>
