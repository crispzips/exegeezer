<script>
	import MinimapTooltip from '#lib/components/MinimapTooltip.svelte';
	import { menuTip } from '#lib/utilities/menuTip.svelte.js';
	import { termSegments } from '#lib/docs/sections.js';
	import { help } from '#lib/monocle/help.svelte.js';

	/** the tooltip's words, with the keywords the documentation explains picked out */
	const segments = $derived(menuTip.help ? [{ text: menuTip.text, section: menuTip.help }] : termSegments(menuTip.text));
	const linked = $derived(segments.some((s) => s.section));

	let innerWidth = $state(0);

	/** a popover lives in the browser's top layer, so the tip shows above an open modal dialog too @param {HTMLElement} node */
	function topLayer(node) {
		node.showPopover?.();
	}
</script>

<svelte:window bind:innerWidth />

<!-- Same bubble as the minimap tooltips (see ParagraphViewer), placed left of the hovered button, or below it for `data-tip-place="below"` (the header menu) -->
{#if menuTip.text}
	<div
		role="tooltip"
		popover="manual"
		use:topLayer
		onpointerenter={() => (menuTip.overBubble = true)}
		onpointerleave={() => {
			menuTip.overBubble = false;
			menuTip.close();
		}}
		class="{linked ? 'pointer-events-auto' : 'pointer-events-none'} fixed inset-auto m-0 overflow-visible z-50 w-max max-w-64 rounded-2xl border border-taupe3 bg-taupe1 px-3 py-1.5 text-xs text-taupe5 shadow-lg {menuTip.place === 'below' ? '-translate-x-1/2' : '-translate-y-1/2'}"
		style={menuTip.place === 'below'
			? `left: clamp(8px, ${menuTip.cx}px, ${innerWidth - 8}px); top: ${menuTip.bottom + 8}px`
			: `right: ${innerWidth - menuTip.x + 8}px; top: clamp(14px, ${menuTip.y}px, calc(100vh - 14px))`}
	>
		{#if linked}
			<!-- keywords the documentation explains open the Help tab at their section (the bubble stays while the pointer is on it) -->
			<span class="font-semibold break-words">{#each segments as seg}{#if seg.section}<a href="/exejeeze?help={seg.section}" onclick={(e) => { e.preventDefault(); const id = seg.section ?? ''; menuTip.overBubble = false; menuTip.owner = null; menuTip.text = ''; menuTip.help = ''; help.goToSection(id); }} class="cursor-help underline decoration-dotted underline-offset-2 hover:text-accent">{seg.text}</a>{:else}{seg.text}{/if}{/each}</span>
		{:else}
			<MinimapTooltip lines={[menuTip.text]} />
		{/if}
	</div>
{/if}
