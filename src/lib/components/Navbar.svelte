<script>
	import { page } from '$app/state';
	import { Superset, UserIdCard, Earth, Binocular, Core, Key } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import SignInDialog from './SignInDialog.svelte';

	/** @type {{ user: { name: string, email: string, admin: boolean } | null }} */
	let { user = null } = $props();
	let signIn;

	const pages = $derived([
		{ href: '/exejeeze', label: 'Texts', Icon: Superset },
		{ href: '/profile', label: 'Profile', Icon: UserIdCard },
		{ href: '/community', label: 'Community', Icon: Earth },
		{ href: '/search', label: 'Search', Icon: Binocular },
		...(user?.admin ? [{ href: '/admin', label: 'Admin', Icon: Core }] : [])
	]);
	/** a persona's or another user's page belongs to the community */
	const current = $derived(/^\/(persona|user)\//.test(page.url.pathname) ? '/community' : (pages.find((p) => page.url.pathname.startsWith(p.href))?.href ?? '/exejeeze'));
</script>

<!-- The vertical menu column: always at the right edge of every page, its shadow to the left making it seem to hover over the page. Pages put their own buttons at its top (the text viewer does); at its bottom is the toggle between the text viewer, the profile (settings included), the community, the search page and, for admins, the admin page -->
<div class="fixed inset-y-0 right-0 z-40 w-(--menu-w) border-l border-taupe2 bg-taupe1 shadow-[-4px_0_10px_-2px_color-mix(in_srgb,var(--color-taupe5)_22%,transparent)]">
	<div class="absolute right-0 bottom-5 left-0 flex flex-col items-center gap-1">
		<div role="group" aria-label="Page" data-menu="column" class="sunk-gutter flex flex-col gap-0.5 p-0.5">
			{#each pages as { href, label, Icon } (href)}
				<a
					{href}
					aria-label={label}
					data-help-for="interfaces {label === 'Texts' ? 'superscript' : label.toLowerCase()}"
					aria-current={current === href ? 'page' : undefined}
					use:tip={label}
					class="inline-flex items-center justify-center rounded-md p-1 text-dark {current === href ? 'bg-taupe3' : ''}"
				><Icon /></a>
			{/each}
		</div>
		<!-- the column is narrow, so the key goes above the words -->
		{#if !user}
			<button onclick={() => signIn.show()} class="flex flex-col items-center gap-0.5 rounded-md bg-dark px-1 py-1 text-[10px] font-medium whitespace-nowrap text-taupe1 hover:bg-taupe5"><Key width={16} height={16} class="shrink-0 text-inherit!" aria-hidden="true" />Sign In</button>
		{/if}
	</div>
</div>

<SignInDialog bind:this={signIn} />
