<script>
	import { help } from '#lib/monocle/help.svelte.js';

	/**
	 * A keyword or label that the documentation explains: it reads as it always did, underlined with dots, and following it
	 * opens the Help tab in Superscript at that section.
	 *
	 * @type {{ section: string, children: import('svelte').Snippet }}
	 */
	let { section, children } = $props();
</script>

<a
	href="/exejeeze?help={section}"
	onclick={(e) => {
		if (e.metaKey || e.ctrlKey || e.shiftKey) return;
		e.preventDefault();
		e.stopPropagation();
		help.goToSection(section);
	}}
	data-help={section}
	class="help-term cursor-help underline decoration-dotted decoration-1 underline-offset-2 hover:text-accent"
	>{@render children()}</a
>
