<script>
	import favicon from '#lib/assets/favicon.svg';
	import { page } from '$app/state';
	import Navbar from '#lib/components/Navbar.svelte';
	import LoggedOut from '#lib/components/LoggedOut.svelte';
	import AccountSwitcher from '#lib/components/AccountSwitcher.svelte';
	import MenuTip from '#lib/components/MenuTip.svelte';
	import ShareAlikeDialog from '#lib/components/ShareAlikeDialog.svelte';
	import CastDialog from '#lib/components/CastDialog.svelte';
	import "../app.css";
	import "katex/dist/katex.min.css";
	let { children, data } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if data.user}
	<Navbar user={data.user} />
	{#if data.switcher}<AccountSwitcher switcher={data.switcher} userId={data.user.id} />{/if}

	<div class="pr-(--menu-w)">
		{@render children()}
	</div>
{:else if page.url.pathname === '/login'}
	<!-- (the way in) -->
	{@render children()}
{:else}
	<!-- the app is for signed-in users: anyone else is told so, with the way in, and sees no menu -->
	<LoggedOut />
{/if}

<!-- the bubble every `use:tip` shows, on whichever page -->
<MenuTip />

<!-- asks before ShareAlike works come into a text, on whichever page -->
<ShareAlikeDialog />

<!-- asks whether a text being imported has characters to find -->
<CastDialog />


