<script>
	/**
	 * The archaic words' icon: a capital Ash (Æ, the old a-e ligature) to match the thesaurus's T and the dictionary's D (see
	 * ThesaurusIcon), drawn as shapes in the same gauge: a stem as heavy as the Wikipedia W's thick strokes (1.5 of the 24 units Boxicons
	 * draws in), hairline diagonal, bars and serifs (0.6), and the W's height (5.7 to 18.5). The A's left stroke is the hairline diagonal;
	 * the E's stem takes the place of its right stroke.
	 *
	 * @type {{ width?: number, height?: number }}
	 */
	let { width = 24, height = 24 } = $props();
</script>

<svg {width} {height} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
	<g transform="translate(0.8 0)">
		<!-- the A's hairline diagonal, its crossbar and its foot serif -->
		<path d="M10.3 5.7H11.1L3.8 17.9H3Z" />
		<path d="M5.5 13.9H11V14.5H5.2Z" />
		<path d="M1.8 17.9H5.4V18.5H1.8Z" />
		<!-- the E's stem, with its slab foot, and the bars: top (its right serif hanging), middle (with its tick) and bottom (its serif rising) -->
		<path d="M11 5.7H12.5V17.9H13.7V18.5H9.8V17.9H11Z" />
		<path d="M12.5 5.7H20.2V8.4H19.5V6.3H12.5Z" />
		<path d="M12.5 11.7H17.4V10.7H18V13.3H17.4V12.3H12.5Z" />
		<path d="M12.5 17.9H19.9V15.9H20.6V18.5H12.5Z" />
	</g>
</svg>
