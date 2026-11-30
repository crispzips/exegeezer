<!-- A text's production status (textStatus.js) as an icon, with its name as the tooltip. -->
<script>
	import { Delta, Scribble, ReadingGlass, Megaphone, MehBlank, Cigarette } from '@boxicons/svelte';
	import ManuscriptIcon from '#lib/components/icons/ManuscriptIcon.svelte';
	import SealedIcon from '#lib/components/icons/SealedIcon.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';

	/** @type {{ status: string, class?: string }} */
	let { status, class: classes = '' } = $props();

	/** @type {Record<string, any>} */
	const icons = {
		draft: Delta,
		scribble: Scribble,
		manuscript: ManuscriptIcon,
		'under review': ReadingGlass,
		published: Megaphone,
		recanted: MehBlank,
		burned: Cigarette,
		sealed: SealedIcon
	};
	const Icon = $derived(icons[status]);
	const name = $derived(status.charAt(0).toUpperCase() + status.slice(1));
</script>

<span class="inline-flex {classes}" role="img" aria-label={name} use:tip={name} data-tip-place="below">
	<Icon width={20} height={20} class="text-inherit!" aria-hidden="true" />
</span>
