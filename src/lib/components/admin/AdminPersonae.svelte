<script>
	import TagBubbles from '#lib/components/TagBubbles.svelte';
	import TagCredits from '#lib/components/TagCredits.svelte';
	import AdminTable from './AdminTable.svelte';
	import Datum from '#lib/components/Datum.svelte';
	import { filterBy } from '#lib/listView.js';
	import { Feather, Scroll, MessageCircleReply } from '@boxicons/svelte';

	/**
	 * Everyone's personae, to be searched, filtered and sorted. Clicking one opens its properties. `tagsOf` gives the
	 * ids of the tags a persona is on, named by `tagName`.
	 *
	 * @type {{
	 *   personae: {
	 *     id: string, name: string, description: string | null, image: string | null, pseudonymous: boolean, createdAt: string,
	 *     isSelf: boolean, locked: boolean, tags: { id: string, name: string, global: boolean }[],
	 *     texts: { id: string, title: string, type: string, productionStatus: string, visibility: string, open: boolean }[]
	 *   }[],
	 *   view: import('#lib/listView.js').ListView, searchHelp?: string, tagsOf: (id: string) => string[], tagName: (id: string) => string,
	 *   credits: { attribution: string | null, licenseUrl: string | null }[], onback: (tab: string) => void, pageSize?: number, side?: boolean, narrow?: boolean
	 * }}
	 */
	let { personae, view = $bindable(), searchHelp, tagsOf, tagName, credits, onback, pageSize, side = false, narrow = false } = $props();

	/** @typedef {(typeof personae)[number]} Persona */
	const note = (/** @type {Persona} */ pa) => (pa.isSelf ? 'default' : pa.locked ? 'in use' : '');
	const yes = (/** @type {boolean} */ b) => (b ? 'Yes' : 'No');

	/** @type {import('#lib/listView.js').ListSpec<Persona>} */
	const spec = $derived({
		search: (pa) => [pa.name, pa.description, ...pa.tags.map((t) => t.name)],
		initial: { sort: 'created', down: false },
		sorts: {
			name: { by: (pa) => pa.name },
			tags: { by: (pa) => pa.tags.map((t) => t.name).join(', ') },
			texts: { by: (pa) => pa.texts.length, down: true },
			pseudonymous: { by: (pa) => yes(pa.pseudonymous), down: true },
			created: { by: (pa) => pa.createdAt, down: true },
			note: { by: note, down: true }
		},
		filters: [
			{ key: 'tag', label: 'Tag', value: (pa) => tagsOf(pa.id), name: tagName },
			{ key: 'pseudonymous', label: 'Pseudonymous', value: (pa) => yes(pa.pseudonymous) },
			{ key: 'default', label: 'Default', value: (pa) => yes(pa.isSelf) },
			{ key: 'inUse', label: 'In use', value: (pa) => yes(pa.locked) },
			{ key: 'texts', label: 'Texts authored', kind: 'range', value: (pa) => pa.texts.length },
			{ key: 'created', label: 'Created', kind: 'dates', value: (pa) => pa.createdAt }
		]
	});

	/** with `narrow`, clicking a datum in a row narrows the table to the rows with the same */
	const narrowBy = $derived(narrow ? (/** @type {string} */ key, /** @type {string | number} */ value) => filterBy(view, spec, key, value) : undefined);

	/** @type {HTMLDialogElement | undefined} */
	let dialog = $state();
	let openId = $state('');
	const detail = $derived(personae.find((x) => x.id === openId));
	function open(/** @type {string} */ id) {
		openId = id;
		dialog?.showModal();
	}
	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
</script>

<AdminTable
	rows={personae}
	{spec}
	bind:view
	{onback}
	{pageSize}
	{side}
	columns={[
		{ key: 'icon', label: '' },
		{ key: 'name', label: 'Name' },
		{ key: 'tags', label: 'Tags' },
		{ key: 'texts', label: 'Texts', end: true },
		{ key: 'pseudonymous', label: 'Pseudonymous' },
		{ key: 'created', label: 'Created', end: true },
		{ key: 'note', label: 'Note', end: true }
	]}
	cols="1.25rem minmax(0,1fr) minmax(0,1fr) 3.5rem 6.5rem 6.5rem 3.5rem"
	width="48rem"
	key={(pa) => pa.id}
	onselect={(pa) => open(pa.id)}
	one="persona"
	many="personae"
	search={searchHelp ?? 'Search personae by name, description or tag'}
	none="There are no personae yet."
>
	{#snippet row(/** @type {Persona} */ pa)}
		<Feather width={18} height={18} />
		<!-- the name opens the persona (the whole row does too, for the mouse) -->
		<button type="button" onclick={(e) => { e.stopPropagation(); open(pa.id); }} class="min-w-0 py-1 text-left">
			<span class="block truncate font-medium text-dark">{pa.name}</span>
			{#if pa.description}<span class="block truncate text-xs text-grey3">{pa.description}</span>{/if}
		</button>
		<span class="min-w-0"><TagBubbles tags={pa.tags} onpick={narrowBy && ((id) => narrowBy('tag', id))} /></span>
		<Datum onfilter={narrowBy && (() => narrowBy('texts', pa.texts.length))} label="{pa.texts.length} texts authored" class="justify-self-end"><span class="text-right text-xs text-dark">{pa.texts.length}</span></Datum>
		<Datum onfilter={narrowBy && (() => narrowBy('pseudonymous', yes(pa.pseudonymous)))} label="pseudonymous {yes(pa.pseudonymous)}" class="justify-self-start"><span class="text-xs text-grey3">{yes(pa.pseudonymous)}</span></Datum>
		<Datum onfilter={narrowBy && (() => narrowBy('created', pa.createdAt))} label="created {day(pa.createdAt)}" class="justify-self-end"><span class="text-right text-xs text-grey3">{day(pa.createdAt)}</span></Datum>
		<Datum onfilter={narrowBy && note(pa) ? () => narrowBy(pa.isSelf ? 'default' : 'inUse', 'Yes') : undefined} label="{note(pa)}" class="justify-self-end"><span class="text-right text-xs text-grey3">{note(pa)}</span></Datum>
	{/snippet}
	{#snippet after(/** @type {Persona[]} */ shown)}
		<!-- the global tag sets' credit, under a list that shows any of their tags -->
		{#if shown.some((pa) => pa.tags.some((t) => t.global))}<div class="my-2"><TagCredits {credits} /></div>{/if}
	{/snippet}
</AdminTable>

<dialog
	bind:this={dialog}
	onclick={(e) => { if (e.target === dialog) dialog?.close(); }}
	aria-label={detail ? `Persona: ${detail.name}` : 'Persona'}
	class="m-auto max-h-[85vh] w-[min(92vw,30rem)] overflow-y-auto rounded-lg border border-taupe2 bg-taupe1 text-dark backdrop:bg-black/40"
>
	{#if detail}
		<div class="flex flex-col gap-3 p-5 text-sm">
			<div class="flex items-center gap-4">
				{#if detail.image}
					<img src={detail.image} alt="" class="size-20 shrink-0 rounded-bubble border-4 border-taupe3 object-cover" />
				{:else}
					<span class="flex size-20 shrink-0 items-center justify-center rounded-bubble border-4 border-taupe3 bg-taupe2"><Feather size="lg" /></span>
				{/if}
				<div class="min-w-0 flex-1">
					<h2 class="truncate text-lg font-semibold">{detail.name}</h2>
					<p class="text-xs text-grey3">Created {day(detail.createdAt)}{detail.isSelf ? ' · a default persona' : ''}</p>
				</div>
			</div>
			<dl class="flex flex-col gap-3">
				<div><dt class="text-grey3">Image address</dt><dd class="break-all">{detail.image || 'None'}</dd></div>
				<div><dt class="text-grey3">Description</dt><dd class="whitespace-pre-line">{detail.description || 'None'}</dd></div>
				<div><dt class="text-grey3">Pseudonymous</dt><dd>{detail.pseudonymous ? 'Yes' : 'No'}</dd></div>
			</dl>
			{#if detail.tags.length}
				<div><span class="text-grey3">Tags</span><TagBubbles tags={detail.tags} /></div>
			{/if}
			<div>
				<span class="text-grey3">Texts authored ({detail.texts.length})</span>
				{#if detail.texts.length}
					<ul class="mt-1 divide-y divide-taupe3">
						{#each detail.texts as t (t.id)}
							{@const Icon = t.type === 'commentary' ? MessageCircleReply : Scroll}
							<li>
								<svelte:element this={t.open ? 'a' : 'span'} href={t.open ? `/exejeeze?text=${t.id}` : undefined} class="flex items-center gap-2 rounded-md px-2 py-1.5 {t.open ? 'hover:bg-taupe2' : ''}">
									<Icon width={18} height={18} class="shrink-0" />
									<span class="min-w-0 flex-1 truncate">{t.title}</span>
									<span class="shrink-0 text-xs text-grey3">{t.productionStatus} · {t.visibility}</span>
								</svelte:element>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="mt-1 text-xs text-grey3">None yet.</p>
				{/if}
			</div>
			<div class="flex justify-end">
				<button type="button" onclick={() => dialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
			</div>
		</div>
	{/if}
</dialog>
