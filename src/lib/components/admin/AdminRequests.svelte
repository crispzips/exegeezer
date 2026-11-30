<script>
	import AdminTable from './AdminTable.svelte';

	/**
	 * Everything waiting for agreement, and every renunciation, each a table to be searched, filtered and sorted. To look
	 * at; a text is linked only where the viewer may open it.
	 *
	 * @type {{
	 *   requests: { id: string, textId: string | null, title: string | null, authors: string[], persona: string | null, what: string, agreed: number, needed: number, createdAt: string, open: boolean }[],
	 *   renunciations: { textId: string, personaId: string, persona: string, title: string, visibility: string, extreme: boolean, createdAt: string, open: boolean }[],
	 *   requestView: import('#lib/listView.js').ListView, renunciationView: import('#lib/listView.js').ListView
	 * }}
	 */
	let { requests, renunciations, requestView = $bindable(), renunciationView = $bindable() } = $props();

	/** @typedef {(typeof requests)[number]} Request */
	/** @typedef {(typeof renunciations)[number]} Renunciation */
	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
	const yes = (/** @type {boolean} */ b) => (b ? 'Yes' : 'No');

	/** @type {import('#lib/listView.js').ListSpec<Request>} */
	const requestSpec = {
		search: (r) => [r.what, r.title, r.persona, ...r.authors],
		initial: { sort: 'asked', down: false },
		sorts: {
			what: { by: (r) => r.what },
			text: { by: (r) => r.title ?? '' },
			authors: { by: (r) => r.authors.join(', ') },
			persona: { by: (r) => r.persona ?? '' },
			agreed: { by: (r) => r.agreed, down: true },
			asked: { by: (r) => r.createdAt, down: true }
		},
		filters: [
			{ key: 'what', label: 'Request', value: (r) => r.what },
			{ key: 'author', label: 'Author', value: (r) => r.authors },
			{ key: 'persona', label: 'Persona', value: (r) => r.persona ?? '' },
			{ key: 'agreed', label: 'Agreed', kind: 'range', value: (r) => r.agreed },
			{ key: 'asked', label: 'Asked', kind: 'dates', value: (r) => r.createdAt }
		]
	};
	/** @type {import('#lib/listView.js').ListSpec<Renunciation>} */
	const renunciationSpec = {
		search: (r) => [r.persona, r.title],
		initial: { sort: 'date', down: true },
		sorts: {
			persona: { by: (r) => r.persona },
			text: { by: (r) => r.title },
			visibility: { by: (r) => r.visibility },
			extreme: { by: (r) => yes(r.extreme), down: true },
			date: { by: (r) => r.createdAt, down: true }
		},
		filters: [
			{ key: 'persona', label: 'Persona', value: (r) => r.persona },
			{ key: 'visibility', label: 'Visibility', value: (r) => r.visibility },
			{ key: 'extreme', label: 'Extreme prejudice', value: (r) => yes(r.extreme) },
			{ key: 'date', label: 'Renounced', kind: 'dates', value: (r) => r.createdAt }
		]
	};
</script>

<!-- a text's title, linked where the viewer may open it -->
{#snippet title(/** @type {string | null} */ id, /** @type {string | null} */ words, /** @type {boolean} */ open)}
	{#if open && id}
		<a href="/exejeeze?text={id}" class="min-w-0 break-words text-dark underline">{words}</a>
	{:else}
		<span class="min-w-0 break-words text-dark">{words ?? '—'}</span>
	{/if}
{/snippet}

<div class="flex flex-col gap-3 text-sm">
	<section aria-label="Waiting for agreement">
		<h2 class="mb-2 font-medium text-dark">Waiting for agreement</h2>
		<AdminTable
			rows={requests}
			spec={requestSpec}
			bind:view={requestView}
			columns={[
				{ key: 'what', label: 'Request' },
				{ key: 'text', label: 'Text' },
				{ key: 'authors', label: 'Authors' },
				{ key: 'persona', label: 'Persona' },
				{ key: 'agreed', label: 'Agreed', end: true },
				{ key: 'asked', label: 'Asked', end: true }
			]}
			cols="minmax(0,1.2fr) minmax(0,1.2fr) minmax(0,1fr) minmax(0,0.8fr) 4.5rem 6.5rem"
			width="48rem"
			key={(r) => r.id}
			one="request"
			many="requests"
			search="Search requests by what they ask, text, author or persona"
			none="Nothing is waiting."
		>
			{#snippet row(/** @type {Request} */ r)}
				<span class="min-w-0 break-words text-dark">{r.what}</span>
				{@render title(r.textId, r.title, r.open)}
				<span class="min-w-0 break-words text-xs text-grey3">{r.authors.join(', ') || '—'}</span>
				<span class="min-w-0 break-words text-xs text-grey3">{r.persona ?? '—'}</span>
				<span class="text-right text-xs text-dark">{r.agreed} of {r.needed}</span>
				<span class="text-right text-xs text-grey3">{day(r.createdAt)}</span>
			{/snippet}
		</AdminTable>
	</section>
	<hr class="border-taupe3" />
	<section aria-label="Renunciations">
		<h2 class="mb-2 font-medium text-dark">Renunciations</h2>
		<AdminTable
			rows={renunciations}
			spec={renunciationSpec}
			bind:view={renunciationView}
			columns={[
				{ key: 'persona', label: 'Persona' },
				{ key: 'text', label: 'Text' },
				{ key: 'visibility', label: 'Visibility' },
				{ key: 'extreme', label: 'Extreme prejudice' },
				{ key: 'date', label: 'Renounced', end: true }
			]}
			cols="minmax(0,1fr) minmax(0,1.5fr) 5.5rem 8rem 6.5rem"
			width="40rem"
			key={(r) => r.textId + r.personaId}
			one="renunciation"
			many="renunciations"
			search="Search renunciations by persona or text"
			none="No one has renounced a text."
		>
			{#snippet row(/** @type {Renunciation} */ r)}
				<span class="min-w-0 break-words text-dark">{r.persona}</span>
				{@render title(r.textId, r.title, r.open)}
				<span class="text-xs text-grey3">{r.visibility}</span>
				<span class="text-xs text-grey3">{yes(r.extreme)}</span>
				<span class="text-right text-xs text-grey3">{day(r.createdAt)}</span>
			{/snippet}
		</AdminTable>
	</section>
</div>
