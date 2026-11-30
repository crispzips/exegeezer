<script>
	import { ArrowOutDownCircleHalf, Clipboard } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';

	/**
	 * What to put in an empty place: three round buttons, a new paragraph, a paragraph loaded from another text, or a
	 * text bubble. It hangs from the point pressed. Tab and the arrow keys move between the buttons; Escape, or going elsewhere, chooses nothing.
	 *
	 * @type {{ x: number, y: number, onpick: (kind: 'paragraph' | 'load' | 'text') => void, oncancel: () => void }}
	 */
	let { x, y, onpick, oncancel } = $props();

	let innerWidth = $state(0);
	let innerHeight = $state(0);
	const left = $derived(Math.max(4, Math.min(x - 80, innerWidth - 164)));
	const top = $derived(y + 12 + 60 > innerHeight ? Math.max(4, y - 72) : y + 12);

	/** @type {HTMLDivElement | undefined} */
	let box = $state();
	$effect(() => {
		box?.querySelector('button')?.focus({ preventScroll: true });
	});

	/** @param {KeyboardEvent} e */
	function onkeydown(e) {
		e.stopPropagation(); // the page and the board must not also act on these keys
		if (e.key === 'Escape') {
			e.preventDefault();
			oncancel();
		} else if (['Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
			e.preventDefault();
			const all = [...(box?.querySelectorAll('button') ?? [])];
			const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey);
			const i = all.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
			all[(i + (back ? -1 : 1) + all.length) % all.length]?.focus();
		}
	}

	/** @param {FocusEvent} e */
	function onfocusout(e) {
		if (!box?.contains(/** @type {Node | null} */ (e.relatedTarget))) oncancel();
	}

	const btn = 'flex h-11 w-11 items-center justify-center rounded-full border border-taupe3 bg-taupe1 text-taupe5 [box-shadow:0_3px_3px_var(--color-taupe4)] hover:bg-taupe2 focus:bg-taupe2 focus:outline-2 focus:outline-taupe4';
</script>

<svelte:window bind:innerWidth bind:innerHeight />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div bind:this={box} role="menu" aria-label="Add a paragraph or a text" tabindex="-1" {onkeydown} {onfocusout} class="pop-in fixed z-50 flex items-center gap-2 rounded-full border border-taupe3 bg-taupe1 p-1 shadow-lg" style="left: {left}px; top: {top}px">
	<button type="button" role="menuitem" aria-label="Paragraph" use:tip={'Paragraph'} data-tip-place="below" onclick={() => onpick('paragraph')} class={btn}>
		<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M4 10c0 3.31 2.69 6 6 6h2v4h2V6h2v14h2V6h3V4H10c-3.31 0-6 2.69-6 6m8 4h-2c-2.21 0-4-1.79-4-4s1.79-4 4-4h2z" /></svg>
	</button>
	<button type="button" role="menuitem" aria-label="Load a paragraph from Exegeezer" use:tip={'Load a paragraph from Exegeezer'} data-tip-place="below" onclick={() => onpick('load')} class={btn}>
		<ArrowOutDownCircleHalf />
	</button>
	<button type="button" role="menuitem" aria-label="Text bubble" use:tip={'Text bubble'} data-tip-place="below" onclick={() => onpick('text')} class={btn}>
		<Clipboard />
	</button>
</div>
