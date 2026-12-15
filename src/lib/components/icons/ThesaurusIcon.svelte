<script>
	/**
	 * The thesaurus's icon: a capital T in the manner of the Wikipedia icon's W, drawn as shapes (not typed, so it looks the same whatever fonts the
	 * reader has) in the W's gauge: a stem as heavy as the W's thick strokes (1.5 of the 24 units Boxicons draws in), hairline bar and serifs
	 * (0.6), and the W's height (5.7 to 18.5).
	 *
	 * @type {{ width?: number, height?: number }}
	 */
	let { width = 24, height = 24 } = $props();
</script>

<svg {width} {height} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
	<!-- the bar with its two hanging serifs, each bracketed (curved into the bar); the stem, bracketed to the bar; the foot, bracketed to the stem -->
	<path d="M5.6 5.7H18.4V8.4H17.7V8Q17.7 6.3 16 6.3H8Q6.3 6.3 6.3 8V8.4H5.6Z" />
	<path d="M11.25 6H12.75V16Q12.75 17.8 14.4 17.8H15.2V18.5H8.8V17.8H9.6Q11.25 17.8 11.25 16Z" />
	<path d="M11.25 8.2Q11.25 6.3 9.4 6.3H11.25ZM12.75 8.2Q12.75 6.3 14.6 6.3H12.75Z" />
</svg>
