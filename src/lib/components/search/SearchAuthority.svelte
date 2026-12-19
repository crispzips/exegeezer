<script>
	import TagBubbles from '#lib/components/TagBubbles.svelte';
	import TagCredits from '#lib/components/TagCredits.svelte';
	import AdminTable from '#lib/components/admin/AdminTable.svelte';
	import Datum from '#lib/components/Datum.svelte';
	import { filterBy } from '#lib/listView.js';
	import { KINDS, kindName } from '#lib/heldRows.js';
	import { ChessPawn, Feather, Hashtag, MessageCircleReply, Scroll } from '@boxicons/svelte';

	/**
	 * Everything that belongs to The Exegeezer (its texts, commentaries, personae, characters and tags: see heldRows.js) in one table, the first
	 * column saying which each row is. It can be searched, filtered and sorted every way the other tables can. Clicking a row opens it (`onopen`).
	 *
	 * @type {{
	 *   rows: import('#lib/heldRows.js').HeldRow[], view: import('#lib/listView.js').ListView, tagName: (id: string) => string,
	 *   credits: { attribution: string | null, licenseUrl: string | null }[],
	 *   onopen: (row: import('#lib/heldRows.js').HeldRow) => void, onback: (tab: string) => void, pageSize?: number, side?: boolean, narrow?: boolean
	 * }}
	 */
	let { rows, view = $bindable(), tagName, credits, onopen, onback, pageSize, side = false, narrow = false } = $props();

	/** @typedef {import('#lib/heldRows.js').HeldRow} Row */
	const icons = { text: Scroll, commentary: MessageCircleReply, persona: Feather, character: ChessPawn, tag: Hashtag };
	const words = (/** @type {Row} */ r) => kindName(r.kind);
	const kindOf = (/** @type {string} */ value) => KINDS.find((k) => k.kind === value)?.one ?? value;

	/** @type {import('#lib/listView.js').ListSpec<Row>} */
	const spec = {
		search: (r) => [r.name, r.detail, r.set, kindName(r.kind), r.status, ...r.people, ...r.tags.map((t) => t.name)],
		initial: { sort: 'kind', down: false },
		sorts: {
			kind: { by: (r) => KINDS.findIndex((k) => k.kind === r.kind) },
			name: { by: (r) => r.name },
			detail: { by: (r) => r.detail },
			tags: { by: (r) => r.tags.map((t) => t.name).join(', ') },
			uses: { by: (r) => r.uses, down: true },
			created: { by: (r) => r.createdAt, down: true }
		},
		filters: [
			{ key: 'kind', label: 'Kind', value: (r) => r.kind, name: kindOf },
			{ key: 'tag', label: 'Tag', value: (r) => r.tags.map((t) => t.id), name: tagName },
			{ key: 'set', label: 'Tag set', value: (r) => r.set },
			{ key: 'person', label: 'Author or persona', value: (r) => r.people, searchable: true },
			{ key: 'status', label: 'Status', value: (r) => r.status },
			{ key: 'visibility', label: 'Visibility', value: (r) => r.visibility },
			{ key: 'year', label: 'Publication year', kind: 'range', value: (r) => r.year ?? NaN },
			{ key: 'uses', label: 'Uses (texts, appearances or works tagged)', kind: 'range', value: (r) => r.uses },
			{ key: 'created', label: 'Created', kind: 'dates', value: (r) => r.createdAt }
		]
	};

	/** with `narrow`, clicking a datum in a row narrows the table to the rows with the same */
	const narrowBy = $derived(narrow ? (/** @type {string} */ key, /** @type {string | number} */ value) => filterBy(view, spec, key, value) : undefined);
	const day = (/** @type {string} */ iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—');
	/** what a row's count counts */
	const usesOf = (/** @type {Row} */ r) => (r.kind === 'persona' ? 'texts authored' : r.kind === 'character' ? 'texts appeared in' : r.kind === 'tag' ? 'works tagged' : '');
</script>

<AdminTable
	{rows}
	{spec}
	bind:view
	{pageSize}
	{side}
	{onback}
	columns={[
		{ key: 'kind', label: 'Kind' },
		{ key: 'name', label: 'Name' },
		{ key: 'detail', label: 'Author, story, set or description' },
		{ key: 'tags', label: 'Tags' },
		{ key: 'uses', label: 'Uses', end: true },
		{ key: 'created', label: 'Created', end: true }
	]}
	cols="7rem minmax(0,1.2fr) minmax(0,1fr) minmax(0,1fr) 3.5rem 6.5rem"
	width="56rem"
	key={(r) => r.key}
	onselect={onopen}
	one="item"
	many="items"
	search="Search exegeezer's own texts, commentaries, personae, characters and tags by name, author, story or tag"
	none="The Exegeezer holds nothing yet."
>
	{#snippet row(/** @type {Row} */ r)}
		{@const Icon = icons[r.kind]}
		<Datum onfilter={narrowBy && (() => narrowBy('kind', r.kind))} label="kind: {words(r)}" class="justify-self-start">
			<span class="inline-flex items-center gap-1.5 text-xs text-grey3"><Icon width={18} height={18} aria-hidden="true" />{words(r)}</span>
		</Datum>
		<!-- the name opens the row (the whole row does too, for the mouse) -->
		<button type="button" onclick={(e) => { e.stopPropagation(); onopen(r); }} class="min-w-0 py-1 text-left"><span class="block truncate font-medium text-dark">{r.name}</span></button>
		<span class="min-w-0 truncate text-xs text-grey3">{r.detail}</span>
		<span class="min-w-0"><TagBubbles tags={r.tags} onpick={narrowBy && ((id) => narrowBy('tag', id))} /></span>
		<Datum onfilter={narrowBy && r.uses ? () => narrowBy('uses', r.uses) : undefined} label="{r.uses} {usesOf(r)}" class="justify-self-end"><span class="text-right text-xs text-dark">{usesOf(r) ? r.uses : ''}</span></Datum>
		<Datum onfilter={narrowBy && r.createdAt ? () => narrowBy('created', r.createdAt) : undefined} label="created {day(r.createdAt)}" class="justify-self-end"><span class="text-right text-xs text-grey3">{day(r.createdAt)}</span></Datum>
	{/snippet}
	{#snippet after(/** @type {Row[]} */ shown)}
		{#if shown.some((r) => r.tags.some((t) => t.global))}<div class="my-2"><TagCredits {credits} /></div>{/if}
	{/snippet}
</AdminTable>
