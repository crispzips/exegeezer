<script>
	/**
	 * The glossary's icon: a capital G to match the thesaurus's T, the dictionary's D and the archaic words' Æ (see ThesaurusIcon): the bowl
	 * a ring that is 1.8 of the 24 units heavy on its left and a hairline (0.6) elsewhere, opened on the right; a hairline bar and a stem
	 * as heavy as the Wikipedia W's thick strokes (1.5); and the W's height (5.7 to 18.5).
	 *
	 * @type {{ width?: number, height?: number }}
	 */
	let { width = 24, height = 24 } = $props();
</script>

<svg {width} {height} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
	<defs>
		<!-- everything but the opening in the bowl's right side -->
		<clipPath id="glossary-g-opening">
			<path clip-rule="evenodd" d="M0 0H24V24H0ZM13.5 8.6H20.5V11.7H13.5Z" />
		</clipPath>
	</defs>
	<g clip-path="url(#glossary-g-opening)">
		<path fill-rule="evenodd" d="M4.9 12.1A6.9 6.4 0 1 0 18.7 12.1A6.9 6.4 0 1 0 4.9 12.1ZM6.7 12.1A5.7 5.8 0 1 1 18.1 12.1A5.7 5.8 0 1 1 6.7 12.1Z" />
	</g>
	<!-- the upper end's beak, the bar, and the stem with its foot -->
	<path d="M18.1 8.6H18.7V7.3H18.1Z" />
	<path d="M12.6 11.7H19.4V12.3H12.6Z" />
	<path d="M17.6 11.7H19.1V17.4H17.6Z" />
</svg>
