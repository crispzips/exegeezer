<script>
	import { invalidateAll } from '$app/navigation';
	import FollowButton from '#lib/components/FollowButton.svelte';
	import PersonaPicture from '#lib/components/PersonaPicture.svelte';
	import { correspond } from '#lib/correspondence.js';
	import { tip } from '#lib/utilities/menuTip.svelte.js';

	/**
	 * A compact card for a user, in three layouts:
	 *  - 'card': a small card (picture, name, bio, relation, follow), for the browse rows
	 *  - 'row': one line of a list (the same facts in columns)
	 *  - 'icon': a picture bubble with the name under it, for the icon view
	 * The name opens the user's page. The follow button submits the community page's `follow` action. A user given with
	 * an `email` is a correspondent: the 'card' shows it, with a button ending the correspondence.
	 *
	 * @type {{
	 *   user: { id: string, name: string, image: string | null, colors: Record<string, string> | null, bio: string, publicTexts: number, memberSince: string, relations: string[], following: boolean, email?: string | null },
	 *   variant?: 'card' | 'row' | 'icon'
	 * }}
	 */
	let { user, variant = 'card' } = $props();

	const name = $derived(user.name || 'No name');
	const since = $derived(new Date(user.memberSince).toLocaleDateString(undefined, { dateStyle: 'medium' }));
	const texts = $derived(`${user.publicTexts} published text${user.publicTexts === 1 ? '' : 's'}`);
	const relation = $derived(user.relations.join(' · '));
	const href = $derived(`/user/${encodeURIComponent(user.id)}`);
	let message = $state('');

	async function end() {
		if (!confirm(`End your correspondence with ${name}? You will no longer see each other's email address.`)) return;
		message = await correspond(user.id, 'end');
		await invalidateAll();
	}
</script>

{#snippet avatar(/** @type {string} */ size)}
	<PersonaPicture image={user.image} colors={user.colors} {size} />
{/snippet}

{#if variant === 'card'}
	<article class="flex w-56 shrink-0 flex-col gap-2 rounded-xl border border-taupe3 bg-taupe1 p-3 shadow-sm">
		<div class="flex items-center gap-2">
			{@render avatar('size-10')}
			<div class="min-w-0 flex-1">
				<a {href} class="block truncate text-sm font-medium text-dark hover:underline">{name}</a>
				<p class="truncate text-xs text-grey3">{texts}</p>
			</div>
		</div>
		<p class="line-clamp-3 min-h-12 text-xs text-dark">{user.bio || '—'}</p>
		{#if user.email}
			<div class="flex flex-col items-start gap-1 border-t border-taupe3 pt-2">
				<a href="mailto:{user.email}" class="w-full truncate text-xs text-dark underline" use:tip={user.email}>{user.email}</a>
				<button type="button" onclick={end} class="rounded-md border border-taupe3 px-2 py-0.5 text-xs hover:bg-taupe2">End correspondence</button>
				{#if message}<p role="alert" class="text-xs text-red">{message}</p>{/if}
			</div>
		{/if}
		<div class="flex items-center justify-between gap-2">
			<span class="min-w-0 truncate text-xs text-grey3" use:tip={relation || 'No relation yet'}>{relation || ' '}</span>
			<FollowButton field="userId" id={user.id} {name} following={user.following} />
		</div>
	</article>
{:else if variant === 'row'}
	<div class="grid grid-cols-[2.25rem_9rem_minmax(0,1fr)_7rem_6rem_2rem] items-center gap-x-3 rounded-md px-1 py-1.5 hover:bg-taupe2">
		{@render avatar('size-9')}
		<a {href} class="truncate text-sm font-medium text-dark hover:underline">{name}</a>
		<span class="truncate text-xs text-dark" use:tip={user.bio || ''}>{user.bio || '—'}</span>
		<span class="truncate text-xs text-grey3" use:tip={relation || ''}>{relation || '—'}</span>
		<span class="truncate text-right text-xs text-grey3">{since}</span>
		<span class="flex justify-end"><FollowButton field="userId" id={user.id} {name} following={user.following} /></span>
	</div>
{:else}
	<div class="relative flex w-20 flex-col items-center gap-1.5" use:tip={[name, texts, relation].filter(Boolean).join(' · ')}>
		{@render avatar('size-16')}
		<a {href} class="w-full truncate rounded-2xl border border-taupe3 bg-taupe1 px-2 py-1 text-center text-xs text-taupe5 shadow-lg hover:bg-taupe2">{name}</a>
		<FollowButton field="userId" id={user.id} {name} following={user.following} />
	</div>
{/if}
