<script>
	import favicon from '#lib/assets/favicon.svg';
	import Navbar from '#lib/components/Navbar.svelte';
	import AccountSwitcher from '#lib/components/AccountSwitcher.svelte';
	import MenuTip from '#lib/components/MenuTip.svelte';
	import ShareAlikeDialog from '#lib/components/ShareAlikeDialog.svelte';
	import "../app.css";
	let { children, data } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<Navbar user={data.user} />
{#if data.switcher && data.user}<AccountSwitcher switcher={data.switcher} userId={data.user.id} />{/if}

<div class="pr-(--menu-w)">
	{@render children()}
</div>

<!-- the bubble every `use:tip` shows, on whichever page -->
<MenuTip />

<!-- asks before ShareAlike works come into a text, on whichever page -->
<ShareAlikeDialog />


