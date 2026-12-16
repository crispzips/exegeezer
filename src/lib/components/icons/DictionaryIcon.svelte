<script>
	/**
	 * The dictionary's icon: a capital D to match the thesaurus's T (see ThesaurusIcon): a stem and bowl as heavy as the Wikipedia W's thick
	 * strokes (1.5 of 24 units), hairline top, foot and serifs (0.6), and the W's height (5.7 to 18.5).
	 *
	 * @type {{ width?: number, height?: number }}
	 */
	let { width = 24, height = 24 } = $props();
</script>

<svg {width} {height} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
	<path fill-rule="evenodd" d="M5.8 5.7H11.6C15.7 5.7 18.4 8.4 18.4 12.1S15.7 18.5 11.6 18.5H5.8V17.8H6.4Q7.6 17.8 7.6 16.6V7.6Q7.6 6.4 6.4 6.4H5.8ZM9.1 6.3V17.9H11.4C14.8 17.9 16.9 15.6 16.9 12.1S14.8 6.3 11.4 6.3Z" />
</svg>
