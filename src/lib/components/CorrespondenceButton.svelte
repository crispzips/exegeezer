<script>
	import { invalidateAll } from '$app/navigation';
	import { At } from '@boxicons/svelte';
	import { correspond } from '#lib/correspondence.js';

	/**
	 * On a user's page, where their email address would be: a button asking them to correspond, then how that stands,
	 * and the address itself once the request is accepted.
	 *
	 * @type {{ userId: string, name: string, state: import('#lib/correspondence.js').Correspondence['state'] | null, email: string | null }}
	 */
	let { userId, name, state: standing, email } = $props();

	let busy = $state(false);
	let message = $state('');
	const shape = 'inline-flex items-center gap-1.5 rounded-md border border-accent px-2.5 py-1.5 text-xs';

	async function request() {
		if (busy || standing) return;
		busy = true;
		message = await correspond(userId, 'request');
		await invalidateAll();
		busy = false;
	}
</script>

{#if standing === 'accepted'}
	<a href="mailto:{email}" class="inline-flex min-w-0 items-center gap-1.5 text-sm text-dark underline"><At size="sm" class="shrink-0" aria-hidden="true" /><span class="break-all">{email}</span></a>
{:else}
	<span class="flex min-w-0 flex-wrap items-center gap-2">
		<!-- `!` beats the app-wide icon colour, so the icon takes the button's -->
		{#if standing === 'received'}
			<a href="/profile?tab=requests" class="{shape} bg-accent/10 text-accent hover:bg-accent/20">
				<At size="sm" class="text-current!" />{name} asks to correspond: answer on your profile
			</a>
		{:else}
			<button
				type="button"
				onclick={request}
				aria-disabled={standing || busy ? true : undefined}
				class="{shape} {standing ? 'cursor-default bg-accent/10 text-accent opacity-60' : 'bg-accent text-on-accent hover:bg-accent/90'}"
			>
				<At size="sm" class="text-current!" />{standing ? 'Correspondence requested' : 'Request correspondence'}
			</button>
		{/if}
		{#if message}<span role="alert" class="text-xs text-red">{message}</span>{/if}
	</span>
{/if}
