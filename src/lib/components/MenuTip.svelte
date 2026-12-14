<script>
	import MinimapTooltip from '#lib/components/MinimapTooltip.svelte';
	import { menuTip } from '#lib/utilities/menuTip.svelte.js';
	import { termSegments } from '#lib/docs/sections.js';
	import { help } from '#lib/monocle/help.svelte.js';

	/** the tooltip's words, with the keywords the documentation explains picked out */
	const segments = $derived(menuTip.help ? [{ text: menuTip.text, section: menuTip.help }] : termSegments(menuTip.text));
	const linked = $derived(segments.some((s) => s.section));

	let innerWidth = $state(0);
	let innerHeight = $state(0);
	/** the bubble's own size (measured), to keep the whole of it inside the window */
	let w = $state(0);
	let h = $state(0);
	const EDGE = 8;

	/** where the bubble goes: its left and top edges, kept at least EDGE px inside the window; below its anchor, or above it when there is no room below, or left of it */
	const at = $derived.by(() => {
		const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
		if (menuTip.place === 'below') {
			const room = innerHeight - EDGE - (menuTip.bottom + 8) >= h;
			return { left: clamp(menuTip.cx - w / 2, EDGE, innerWidth - EDGE - w), top: room ? menuTip.bottom + 8 : clamp(menuTip.top - 8 - h, EDGE, innerHeight - EDGE - h) };
		}
		return { left: clamp(menuTip.x - 8 - w, EDGE, innerWidth - EDGE - w), top: clamp(menuTip.y - h / 2, EDGE, innerHeight - EDGE - h) };
	});

	/** a popover lives in the browser's top layer, so the tip shows above an open modal dialog too @param {HTMLElement} node */
	function topLayer(node) {
		node.showPopover?.();
	}
</script>

<svelte:window bind:innerWidth bind:innerHeight />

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
		bind:offsetWidth={w}
		bind:offsetHeight={h}
		class="{linked ? 'pointer-events-auto' : 'pointer-events-none'} fixed inset-auto m-0 overflow-visible z-50 w-max max-w-64 rounded-2xl border border-taupe3 bg-taupe1 px-3 py-1.5 text-xs text-taupe5 shadow-lg"
		style="left: {at.left}px; top: {at.top}px"
	>
		{#if linked}
			<!-- keywords the documentation explains open the Help tab at their section (the bubble stays while the pointer is on it) -->
			<span class="font-semibold break-words">{#each segments as seg}{#if seg.section}<a href="/exejeeze?help={seg.section}" onclick={(e) => { e.preventDefault(); const id = seg.section ?? ''; menuTip.overBubble = false; menuTip.owner = null; menuTip.text = ''; menuTip.help = ''; help.goToSection(id); }} class="cursor-help underline decoration-dotted underline-offset-2 hover:text-accent">{seg.text}</a>{:else}{seg.text}{/if}{/each}</span>
		{:else}
			<MinimapTooltip lines={[menuTip.text]} />
		{/if}
	</div>
{/if}
