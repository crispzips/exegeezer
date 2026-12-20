<!-- The tabs of the search, admin and profile pages (Exegeezer, on the search page, is the logo): a sunken menu like the vertical one, laid flat. Each tab is an icon, with its name as the tooltip. -->
<script>
	import { UserIdCard, Earth, Scroll, MessageBubbleCaptions, Feather, Hashtag, EnvelopeAlt, Hurricane, Gear, ChessPawn, Wind, Icon8Ball } from '@boxicons/svelte';
	import LogoIcon from '#lib/components/icons/LogoIcon.svelte';
	import ExegeezerIcon from '#lib/components/icons/ExegeezerIcon.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';

	const icons = /** @type {Record<string, typeof Earth>} */ ({
		Profile: UserIdCard,
		Users: Earth,
		Authority: ExegeezerIcon,
		Texts: Scroll,
		Commentaries: MessageBubbleCaptions,
		Personae: Feather,
		Characters: ChessPawn,
		Tags: Hashtag,
		Requests: EnvelopeAlt,
		Circulation: Hurricane,
		'Outside resources': Wind,
		Exegeezer: LogoIcon,
		Icons: Icon8Ball,
		Settings: Gear
	});

	/** the tabs whose icon is drawn in another style than Boxicons' outline */
	const packs = /** @type {Record<string, string>} */ ({ Icons: 'filled' });

	/**
	 * `help` names, for each tab, the section of the documentation its tooltip links to.
	 * `counts` puts a number beside the icon of the tab it is keyed by, when above nought.
	 * @type {{ label: string, tabs: string[], tab: string, counts?: Record<string, number>, help?: Record<string, string>, onchoose: (tab: string) => void }}
	 */
	let { label, tabs, tab, counts = {}, help = {}, onchoose } = $props();
</script>

<div role="tablist" aria-label={label} data-menu="row" class="sunk-gutter mb-5 flex w-fit max-w-full flex-wrap gap-0.5 p-0.5">
	{#each tabs as t (t)}
		{@const Icon = icons[t]}
		<button
			type="button"
			role="tab"
			id="tab-{t.replaceAll(' ', '-')}"
			aria-selected={tab === t}
			aria-controls="panel-{t.replaceAll(' ', '-')}"
			aria-label={counts[t] ? `${t} (${counts[t]})` : t}
			use:tip={t}
			data-tip-place="below"
			data-tip-help={help[t]}
			onclick={() => onchoose(t)}
			class="inline-flex items-center justify-center rounded-md p-1.5 text-dark {tab === t ? 'bg-taupe3' : ''}"
		>
			<Icon pack={packs[t]} width={28} height={28} aria-hidden="true" />{#if counts[t]}<span data-keep class="ml-1 rounded-full bg-accent px-1.5 text-xs font-medium text-on-accent">{counts[t]}</span>{/if}
		</button>
	{/each}
</div>
