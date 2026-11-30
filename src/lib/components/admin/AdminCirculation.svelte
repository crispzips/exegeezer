<script>
	import AdminTable from './AdminTable.svelte';

	/**
	 * Every text circulated, with whom it is circulated to, and every user's groups, each a table to be searched,
	 * filtered and sorted. To look at. Without `circulated` (the search page, which lists no private text), only the groups.
	 *
	 * @type {{
	 *   circulated?: { id: string, title: string, authors: string[], open: boolean, shares: { name: string, privilege: string }[] }[],
	 *   groups: { id: string, name: string, owner: string, members: { id: string, name: string }[] }[],
	 *   textView?: import('#lib/listView.js').ListView, groupView: import('#lib/listView.js').ListView
	 * }}
	 */
	let { circulated, groups, textView = $bindable(), groupView = $bindable() } = $props();

	/** @typedef {NonNullable<typeof circulated>[number]} Circulated */
	/** @typedef {(typeof groups)[number]} Group */
	const to = (/** @type {Circulated} */ t) => t.shares.map((s) => `${s.name} (${s.privilege})`).join(', ');
	const members = (/** @type {Group} */ g) => g.members.map((m) => m.name).join(', ');

	/** @type {import('#lib/listView.js').ListSpec<Circulated>} */
	const textSpec = {
		search: (t) => [t.title, ...t.authors, ...t.shares.map((s) => s.name)],
		initial: { sort: 'title', down: false },
		sorts: {
			title: { by: (t) => t.title },
			authors: { by: (t) => t.authors.join(', ') },
			to: { by: to },
			recipients: { by: (t) => t.shares.length, down: true }
		},
		filters: [
			{ key: 'author', label: 'Author', value: (t) => t.authors },
			{ key: 'to', label: 'Circulated to', value: (t) => t.shares.map((s) => s.name) },
			{ key: 'privilege', label: 'Privilege', value: (t) => t.shares.map((s) => s.privilege) },
			{ key: 'recipients', label: 'Recipients', kind: 'range', value: (t) => t.shares.length }
		]
	};
	/** @type {import('#lib/listView.js').ListSpec<Group>} */
	const groupSpec = {
		search: (g) => [g.name, g.owner, ...g.members.map((m) => m.name)],
		initial: { sort: 'owner', down: false },
		sorts: {
			name: { by: (g) => g.name },
			owner: { by: (g) => g.owner },
			members: { by: members },
			size: { by: (g) => g.members.length, down: true }
		},
		filters: [
			{ key: 'owner', label: 'Owner', value: (g) => g.owner },
			{ key: 'member', label: 'Member', value: (g) => g.members.map((m) => m.name) },
			{ key: 'size', label: 'Number of members', kind: 'range', value: (g) => g.members.length }
		]
	};
</script>

<div class="flex flex-col gap-3 text-sm">
	{#if circulated && textView}
		<section aria-label="Circulated texts">
			<h2 class="mb-2 font-medium text-dark">Circulated texts</h2>
			<AdminTable
				rows={circulated}
				spec={textSpec}
				bind:view={textView}
				columns={[
					{ key: 'title', label: 'Title' },
					{ key: 'authors', label: 'Authors' },
					{ key: 'to', label: 'Circulated to' },
					{ key: 'recipients', label: 'Recipients', end: true }
				]}
				cols="minmax(0,1.2fr) minmax(0,1fr) minmax(0,1.5fr) 5.5rem"
				width="40rem"
				key={(t) => t.id}
				one="circulated text"
				many="circulated texts"
				search="Search circulated texts by title, author or recipient"
				none="Nothing has been circulated."
			>
				{#snippet row(/** @type {Circulated} */ t)}
					{#if t.open}
						<a href="/exejeeze?text={t.id}" class="min-w-0 break-words text-dark underline">{t.title}</a>
					{:else}
						<span class="min-w-0 break-words text-dark">{t.title}</span>
					{/if}
					<span class="min-w-0 break-words text-xs text-grey3">{t.authors.join(', ') || '—'}</span>
					<span class="min-w-0 break-words text-xs text-grey3">{to(t)}</span>
					<span class="text-right text-xs text-dark">{t.shares.length}</span>
				{/snippet}
			</AdminTable>
		</section>
		<hr class="border-taupe3" />
	{/if}
	<section aria-label="Groups">
		<h2 class="mb-2 font-medium text-dark">Groups</h2>
		<AdminTable
			rows={groups}
			spec={groupSpec}
			bind:view={groupView}
			columns={[
				{ key: 'name', label: 'Group' },
				{ key: 'owner', label: 'Owner' },
				{ key: 'members', label: 'Members' },
				{ key: 'size', label: 'Number', end: true }
			]}
			cols="minmax(0,1fr) minmax(0,1fr) minmax(0,1.8fr) 4.5rem"
			width="36rem"
			key={(g) => g.id}
			one="group"
			many="groups"
			search="Search groups by name, owner or member"
			none="There are no groups."
		>
			{#snippet row(/** @type {Group} */ g)}
				<span class="min-w-0 break-words font-medium text-dark">{g.name}</span>
				<span class="min-w-0 break-words text-xs text-grey3">{g.owner}</span>
				<span class="min-w-0 break-words text-xs text-grey3">{members(g) || 'No members yet'}</span>
				<span class="text-right text-xs text-dark">{g.members.length}</span>
			{/snippet}
		</AdminTable>
	</section>
</div>
