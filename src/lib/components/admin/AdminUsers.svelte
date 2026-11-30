<script>
	import PersonaPicture from '#lib/components/PersonaPicture.svelte';
	import AdminTable from './AdminTable.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { renderMarkdown } from '#lib/utilities/renderMarkdown.js';

	/**
	 * Every user, to be searched, filtered and sorted. Clicking one opens what their profile tells them of their account.
	 * Clicking a number of texts or commentaries runs `onshow`, to list that user's.
	 *
	 * @type {{
	 *   users: {
	 *     id: string, name: string, email: string, emailVerified: boolean, admin: boolean, image: string | null,
	 *     colors: Record<string, string> | null, about: string, aboutText: { id: string, title: string } | null,
	 *     textCount: number, commentaryCount: number, createdAt: string, updatedAt: string
	 *   }[],
	 *   view: import('#lib/listView.js').ListView,
	 *   onshow: (what: 'texts' | 'commentaries', userId: string) => void
	 * }}
	 */
	let { users, view = $bindable(), onshow } = $props();

	/** @typedef {(typeof users)[number]} User */
	const yes = (/** @type {boolean} */ b) => (b ? 'Yes' : 'No');
	const role = (/** @type {User} */ u) => (u.admin ? 'Admin' : 'User');

	/** @type {import('#lib/listView.js').ListSpec<User>} */
	const spec = {
		search: (u) => [u.name, u.email],
		initial: { sort: 'since', down: false },
		sorts: {
			name: { by: (u) => u.name },
			email: { by: (u) => u.email },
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
	/** @type {HTMLDialogElement | undefined} */
	let dialog = $state();
	let openId = $state('');
	const picked = $derived(users.find((u) => u.id === openId));
	function open(/** @type {string} */ id) {
		openId = id;
		dialog?.showModal();
	}
	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
	const fmt = (/** @type {string} */ iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
</script>

<!-- one of a user's numbers: a button listing what it counts, where there is anything -->
{#snippet number(/** @type {User} */ u, /** @type {'texts' | 'commentaries'} */ what, /** @type {number} */ n)}
	{#if n}
		<button type="button" onclick={(e) => { e.stopPropagation(); dialog?.close(); onshow(what, u.id); }} aria-label="Show the {what} of {u.name || 'this user'} ({n})" use:tip={`Show this user's ${what}`} data-tip-place="below" class="min-w-8 justify-self-end rounded-md px-2 py-0.5 text-right text-xs text-dark underline underline-offset-4 hover:bg-taupe3">{n}</button>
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
		{ key: 'email', label: 'Email' },
		{ key: 'role', label: 'Role' },
		{ key: 'confirmed', label: 'Confirmed' },
		{ key: 'texts', label: 'Texts', end: true },
		{ key: 'commentaries', label: 'Commentaries', end: true },
		{ key: 'since', label: 'Member since', end: true }
	]}
	cols="2.25rem minmax(0,1fr) minmax(0,1.4fr) 3.5rem 5.5rem 3.5rem 7rem 7rem"
	width="54rem"
	key={(u) => u.id}
	onselect={(u) => open(u.id)}
	one="user"
	many="users"
	search="Search users by name or email"
	none="There are no users yet."
>
	{#snippet row(/** @type {User} */ u)}
		<PersonaPicture image={u.image} colors={u.colors} size="size-9" />
		<!-- the name opens the user (the whole row does too, for the mouse) -->
		<button type="button" onclick={(e) => { e.stopPropagation(); open(u.id); }} class="min-w-0 truncate py-1 text-left font-medium text-dark">{u.name || 'No name'}</button>
		<span class="truncate text-xs text-dark" title={u.email}>{u.email}</span>
		<span class="text-xs text-grey3">{role(u)}</span>
		<span class="text-xs text-grey3">{yes(u.emailVerified)}</span>
		{@render number(u, 'texts', u.textCount)}
		{@render number(u, 'commentaries', u.commentaryCount)}
		<span class="text-right text-xs text-grey3">{day(u.createdAt)}</span>
	{/snippet}
</AdminTable>

<dialog
	bind:this={dialog}
	onclick={(e) => { if (e.target === dialog) dialog?.close(); }}
	aria-label={picked ? `User: ${picked.name}` : 'User'}
	class="m-auto max-h-[85vh] w-[min(92vw,34rem)] overflow-y-auto rounded-lg border border-taupe2 bg-taupe1 text-dark backdrop:bg-black/40"
>
	<!-- (padded inside, so a click on the padding isn't taken for one outside) -->
	{#if picked}
		<div class="flex flex-col gap-4 p-5 text-sm">
			<div class="flex items-center gap-4">
				<PersonaPicture image={picked.image} colors={picked.colors} size="size-20" />
				<div class="min-w-0 flex-1">
					<h2 class="truncate text-lg font-semibold">{picked.name || 'No name'}</h2>
					{#if picked.admin}<p class="text-xs text-grey3">Admin</p>{/if}
				</div>
			</div>
			<section aria-label="About">
				<h3 class="mb-1 font-medium">About</h3>
				{#if picked.aboutText}
					<p class="text-grey3">The published text <a href="/exejeeze?text={picked.aboutText.id}" class="underline">{picked.aboutText.title}</a></p>
				{:else if picked.about.trim()}
					<div class="md flex flex-col gap-2">{@html renderMarkdown(picked.about)}</div>
				{:else}
					<p class="text-grey3">Nothing here yet.</p>
				{/if}
			</section>
			<hr class="border-taupe3" />
			<div class="flex flex-col gap-1">
				<span class="font-medium">Email</span>
				<span class="break-all text-grey3">{picked.email}</span>
				<span class="mt-2 font-medium">Email confirmed</span>
				<span class="text-grey3">{picked.emailVerified ? 'Yes' : 'No'}</span>
			</div>
			<hr class="border-taupe3" />
			<dl class="grid grid-cols-2 gap-y-2">
				<dt class="text-grey3">Member since</dt><dd class="text-right">{fmt(picked.createdAt)}</dd>
				<dt class="text-grey3">Last updated</dt><dd class="text-right">{fmt(picked.updatedAt)}</dd>
				<dt class="text-grey3">Texts</dt><dd class="flex justify-end">{@render number(picked, 'texts', picked.textCount)}</dd>
				<dt class="text-grey3">Commentaries</dt><dd class="flex justify-end">{@render number(picked, 'commentaries', picked.commentaryCount)}</dd>
				<dt class="text-grey3">Account ID</dt><dd class="truncate text-right font-mono text-xs">{picked.id}</dd>
			</dl>
			<div class="flex justify-end">
				<button type="button" onclick={() => dialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
			</div>
		</div>
	{/if}
</dialog>
