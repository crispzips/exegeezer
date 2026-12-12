<!-- A button told only its icon and its words. It shows as its icon, its words, or both, as the menu symbolism says (Settings >
     Appearance, see app.css and `tip`), so nothing at the place of use writes words into a button or chooses how it shows.
     The words are also its tooltip and its accessible name. `variant`: 'primary' (accent fill), 'outline', or 'plain' (the default).
     Anything else (onclick, disabled, aria-pressed, class...) goes on to the button itself. -->
<script>
	import { tip } from '#lib/utilities/menuTip.svelte.js';

	/**
	 * @type {{ icon: any, label: string, variant?: 'primary' | 'outline' | 'plain', size?: number, place?: 'left' | 'below', class?: string } & Record<string, any>}
	 */
	let { icon: Icon, label, variant = 'plain', size = 18, place = 'left', class: classes = '', ...rest } = $props();

	const looks = { primary: 'bg-accent text-on-accent hover:bg-accent/90', outline: 'border border-accent text-dark hover:bg-taupe2', plain: 'text-dark hover:bg-taupe2' };
</script>

<button type="button" aria-label={label} use:tip={label} data-tip-place={place} {...rest} class="inline-flex shrink-0 items-center justify-center rounded-md p-1.5 disabled:cursor-not-allowed disabled:opacity-50 {looks[variant]} {classes}">
	<Icon width={size} height={size} aria-hidden="true" />
</button>
