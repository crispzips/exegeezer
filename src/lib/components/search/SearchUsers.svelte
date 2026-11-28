<script>
	import { goto } from '$app/navigation';
	import PersonaPicture from '#lib/components/PersonaPicture.svelte';
	import AdminTable from '#lib/components/admin/AdminTable.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';

	/**
	 * Every user, to be searched, filtered and sorted. Clicking one goes to their page. Clicking a number of texts or
	 * commentaries runs `onshow`, to list that user's.
	 *
	 * @type {{
	 *   users: {
	 *     id: string, name: string, emailVerified: boolean, admin: boolean, image: string | null,
	 *     colors: Record<string, string> | null, textCount: number, commentaryCount: number, createdAt: string
	 *   }[],
	 *   view: import('#lib/listView.js').ListView,
	 *   onshow: (what: 'texts' | 'commentaries', userId: string) => void
	 * }}
	 */
	let { users, view = $bindable(), onshow } = $props();

	/** @typedef {(typeof users)[number]} User */
	const yes = (/** @type {boolean} */ b) => (b ? 'Yes' : 'No');
	const role = (/** @type {User} */ u) => (u.admin ? 'Admin' : 'User');
	// (one's own leads on to the profile)
	const page = (/** @type {User} */ u) => `/user/${encodeURIComponent(u.id)}`;

	/** @type {import('#lib/listView.js').ListSpec<User>} */
	const spec = {
		search: (u) => [u.name],
		sorts: {
			name: { by: (u) => u.name },
			role: { by: role },
			confirmed: { by: (u) => yes(u.emailVerified), down: true },
			texts: { by: (u) => u.textCount, down: true },
			commentaries: { by: (u) => u.commentaryCount, down: true },
			since: { by: (u) => u.createdAt, down: true }
		},
		filters: [
			{ key: 'role', label: 'Role', value: role },
			{ key: 'confirmed', label: 'Confirmed', value: (u) => yes(u.emailVerified) },
			{ key: 'texts', label: 'Texts', kind: 'range', value: (u) => u.textCount },
			{ key: 'commentaries', label: 'Commentaries', kind: 'range', value: (u) => u.commentaryCount },
			{ key: 'since', label: 'Member since', kind: 'dates', value: (u) => u.createdAt }
		]
	};
	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
</script>

<!-- one of a user's numbers: a button listing what it counts, where there is anything -->
{#snippet number(/** @type {User} */ u, /** @type {'texts' | 'commentaries'} */ what, /** @type {number} */ n)}
	{#if n}
		<button type="button" onclick={(e) => { e.stopPropagation(); onshow(what, u.id); }} aria-label="Show the {what} of {u.name || 'this user'} ({n})" use:tip={`Show this user's ${what}`} data-tip-place="below" class="min-w-8 justify-self-end rounded-md px-2 py-0.5 text-right text-xs text-dark underline underline-offset-4 hover:bg-taupe3">{n}</button>
	{:else}
		<span class="justify-self-end px-2 text-right text-xs text-grey3">0</span>
	{/if}
{/snippet}

<AdminTable
	rows={users}
	{spec}
	bind:view
	columns={[
		{ key: 'picture', label: '' },
		{ key: 'name', label: 'Name' },
		{ key: 'role', label: 'Role' },
		{ key: 'confirmed', label: 'Confirmed' },
		{ key: 'texts', label: 'Texts', end: true },
		{ key: 'commentaries', label: 'Commentaries', end: true },
		{ key: 'since', label: 'Member since', end: true }
	]}
	cols="2.25rem minmax(0,1fr) 3.5rem 5.5rem 3.5rem 7rem 7rem"
	width="42rem"
	key={(u) => u.id}
	onselect={(u) => goto(page(u))}
	one="user"
	many="users"
	search="Search users by name"
	none="There are no users yet."
>
	{#snippet row(/** @type {User} */ u)}
		<PersonaPicture image={u.image} colors={u.colors} size="size-9" />
		<!-- the name links to the user's page (the whole row goes there too, for the mouse) -->
		<a href={page(u)} onclick={(e) => e.stopPropagation()} class="min-w-0 truncate py-1 font-medium text-dark">{u.name || 'No name'}</a>
		<span class="text-xs text-grey3">{role(u)}</span>
		<span class="text-xs text-grey3">{yes(u.emailVerified)}</span>
		{@render number(u, 'texts', u.textCount)}
		{@render number(u, 'commentaries', u.commentaryCount)}
		<span class="text-right text-xs text-grey3">{day(u.createdAt)}</span>
	{/snippet}
</AdminTable>
