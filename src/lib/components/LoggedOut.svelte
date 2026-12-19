<!-- What a visitor who is not signed in sees on every page but the sign-in page: Exegeezer is for signed-in users, so this says so and offers
     the two ways in. No menu is shown with it. -->
<script>
	import { goto } from '$app/navigation';
	import { Key, UserPlus } from '@boxicons/svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import LogoIcon from '#lib/components/icons/LogoIcon.svelte';
</script>

<svelte:head><title>Sign in · Exegeezer</title></svelte:head>

<main class="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-10">
	<div class="flex flex-col items-center gap-4 rounded-2xl border border-taupe3 bg-taupe1 p-8 text-center shadow-md">
		<span role="img" aria-label="Exegeezer" class="inline-flex text-dark [&>svg]:size-12"><LogoIcon /></span>
		<h1 class="text-2xl font-semibold text-dark">You are not signed in</h1>
		<p class="text-sm text-grey3">Exegeezer is for signed-in users. Log in to open your texts, or create an account to begin.</p>
		<div class="mt-2 flex items-center gap-3">
			<IconButton icon={Key} label="Log in" variant="primary" size={22} place="below" class="p-2.5" onclick={() => goto('/login')} />
			<IconButton icon={UserPlus} label="Create an account" variant="outline" size={22} place="below" class="p-2.5" onclick={() => goto('/login?mode=signup')} />
		</div>
	</div>
</main>
