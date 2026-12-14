<script>
	import { tip } from '#lib/utilities/menuTip.svelte.js';

	/**
	 * The tags on a row of a list, as tiny bubbles in at most two rows. Where they don't all fit, the last bubble counts
	 * the rest; hovering names them all.
	 *
	 * With `onpick`, each bubble is a button that runs it with the tag's id (a list narrows to that tag).
	 *
	 * @type {{ tags: { id: string, name: string }[], onpick?: (id: string) => void }}
	 */
	let { tags, onpick } = $props();

	const names = $derived(tags.map((t) => t.name).join(' · '));

	/**
	 * Hides bubbles from the end until what shows, the count included, takes two rows; again whenever the width changes.
	 * @param {HTMLElement} node
	 */
	function twoRows(node) {
		const bubbles = /** @type {HTMLElement[]} */ ([...node.querySelectorAll('[data-tag]')]);
		const more = /** @type {HTMLElement} */ (node.querySelector('[data-more]'));
		const rows = () =>
			new Set(
				[...bubbles, more].filter((b) => !b.hidden).map((b) => /** @type {any} */ (b).offsetTop)
			).size;
		let width = -1;
		const watch = new ResizeObserver(() => {
			if (node.clientWidth === width) return;
			width = node.clientWidth;
			for (const b of bubbles) b.hidden = false;
			more.hidden = true;
			for (let n = 1; n < bubbles.length && rows() > 2; n++) {
				bubbles[bubbles.length - n].hidden = true;
				more.textContent = `+${n}`;
				more.hidden = false;
			}
		});
		watch.observe(node);
		return { destroy: () => watch.disconnect() };
	}

	const bubble =
		'rounded-full border border-taupe3 bg-taupe2 px-1.5 text-[0.65rem] leading-3.5 text-dark';
</script>

{#if tags.length}
	<span class="block min-w-0 py-1.5" use:tip={names} data-tip-place="below">
		{#if !onpick}<span class="sr-only">Tags: {names}</span>{/if}
		<!-- (made anew when the tags change, so they are measured afresh) -->
		{#key names}
			<span use:twoRows class="flex flex-wrap gap-0.5" aria-hidden={onpick ? undefined : 'true'}>
				{#each tags as tag (tag.id)}
					<!-- (never so wide that the count can't sit beside it) -->
					{#if onpick}
						<button type="button" data-tag onclick={(e) => { e.stopPropagation(); onpick(tag.id); }} aria-label="Show only: tag {tag.name}" class="max-w-[calc(100%-2.25rem)] truncate hover:bg-taupe3 {bubble}">{tag.name}</button>
					{:else}
						<span data-tag class="max-w-[calc(100%-2.25rem)] truncate {bubble}">{tag.name}</span>
					{/if}
				{/each}
				<span data-more hidden class={bubble}></span>
			</span>
		{/key}
	</span>
{/if}
