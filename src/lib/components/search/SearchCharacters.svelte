<script>
	import TagBubbles from '#lib/components/TagBubbles.svelte';
	import TagCredits from '#lib/components/TagCredits.svelte';
	import AdminTable from '#lib/components/admin/AdminTable.svelte';
	import Datum from '#lib/components/Datum.svelte';
	import { filterBy } from '#lib/listView.js';
	import { ChessPawn, Scroll } from '@boxicons/svelte';

	/**
	 * The characters of public texts, to be searched, filtered and sorted. Clicking one opens its details. `tagsOf` gives
	 * the ids of the tags a character is on, named by `tagName`.
	 *
	 * @type {{
	 *   characters: {
	 *     id: string, name: string, story: string | null, createdAt: string,
	 *     tags: { id: string, name: string, global: boolean }[],
	 *     personae: { id: string, name: string }[], texts: { id: string, title: string }[]
	 *   }[],
	 *   view: import('#lib/listView.js').ListView, tagsOf: (id: string) => string[], tagName: (id: string) => string,
	 *   credits: { attribution: string | null, licenseUrl: string | null }[], onback: (tab: string) => void, pageSize?: number, side?: boolean, narrow?: boolean
	 * }}
	 */
	let { characters, view = $bindable(), tagsOf, tagName, credits, onback, pageSize, side = false, narrow = false } = $props();

	/** @typedef {(typeof characters)[number]} Character */

	/** @type {import('#lib/listView.js').ListSpec<Character>} */
	const spec = $derived({
		search: (c) => [c.name, c.story, ...c.tags.map((t) => t.name), ...c.texts.map((t) => t.title), ...c.personae.map((p) => p.name)],
		initial: { sort: 'name', down: false },
		sorts: {
			name: { by: (c) => c.name },
			tags: { by: (c) => c.tags.map((t) => t.name).join(', ') },
			texts: { by: (c) => c.texts.length, down: true },
			created: { by: (c) => c.createdAt, down: true }
		},
		filters: [
			{ key: 'tag', label: 'Tag', value: (c) => tagsOf(c.id), name: tagName },
			{ key: 'texts', label: 'Texts appeared in', kind: 'range', value: (c) => c.texts.length },
			{ key: 'created', label: 'Created', kind: 'dates', value: (c) => c.createdAt }
		]
	});

	/** with `narrow`, clicking a datum in a row narrows the table to the rows with the same */
	const narrowBy = $derived(narrow ? (/** @type {string} */ key, /** @type {string | number} */ value) => filterBy(view, spec, key, value) : undefined);

	/** @type {HTMLDialogElement | undefined} */
	let dialog = $state();
	let openId = $state('');
	const detail = $derived(characters.find((x) => x.id === openId));
	function open(/** @type {string} */ id) {
		openId = id;
		dialog?.showModal();
	}
	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
</script>

<AdminTable
	rows={characters}
	{spec}
	bind:view
	{pageSize}
	{side}
	{onback}
	columns={[
		{ key: 'icon', label: '' },
		{ key: 'name', label: 'Name' },
		{ key: 'tags', label: 'Tags' },
		{ key: 'texts', label: 'Texts', end: true },
		{ key: 'created', label: 'Created', end: true }
	]}
	cols="1.25rem minmax(0,1fr) minmax(0,1fr) 3.5rem 6.5rem"
	width="42rem"
	key={(c) => c.id}
	onselect={(c) => open(c.id)}
	one="character"
	many="characters"
	search="Search exegeezer characters by name, story, tag, or text"
	none="There are no characters in public texts yet."
>
	{#snippet row(/** @type {Character} */ c)}
		<ChessPawn width={18} height={18} />
		<button type="button" onclick={(e) => { e.stopPropagation(); open(c.id); }} class="min-w-0 py-1 text-left">
			<span class="block truncate font-medium text-dark">{c.name}</span>
			{#if c.story}<span class="block truncate text-xs text-grey3">{c.story}</span>{/if}
		</button>
		<span class="min-w-0"><TagBubbles tags={c.tags} onpick={narrowBy && ((id) => narrowBy('tag', id))} /></span>
		<Datum onfilter={narrowBy && (() => narrowBy('texts', c.texts.length))} label="{c.texts.length} texts appeared in" class="justify-self-end"><span class="text-right text-xs text-dark">{c.texts.length}</span></Datum>
		<Datum onfilter={narrowBy && (() => narrowBy('created', c.createdAt))} label="created {day(c.createdAt)}" class="justify-self-end"><span class="text-right text-xs text-grey3">{day(c.createdAt)}</span></Datum>
	{/snippet}
	{#snippet after(/** @type {Character[]} */ shown)}
		{#if shown.some((c) => c.tags.some((t) => t.global))}<div class="my-2"><TagCredits {credits} /></div>{/if}
	{/snippet}
</AdminTable>

<dialog
	bind:this={dialog}
	onclick={(e) => { if (e.target === dialog) dialog?.close(); }}
	aria-label={detail ? `Character: ${detail.name}` : 'Character'}
	class="m-auto max-h-[85vh] w-[min(92vw,30rem)] overflow-y-auto rounded-lg border border-taupe2 bg-taupe1 text-dark backdrop:bg-black/40"
>
	{#if detail}
		<div class="flex flex-col gap-3 p-5 text-sm">
			<div>
				<h2 class="truncate text-lg font-semibold">{detail.name}</h2>
				<p class="text-xs text-grey3">Created {day(detail.createdAt)}</p>
			</div>
			<dl class="flex flex-col gap-3">
				<div><dt class="text-grey3">Story</dt><dd class="whitespace-pre-line">{detail.story || 'None'}</dd></div>
				<div><dt class="text-grey3">Personae</dt><dd>{detail.personae.map((p) => p.name).join(', ') || 'None'}</dd></div>
			</dl>
			{#if detail.tags.length}
				<div><span class="text-grey3">Tags</span><TagBubbles tags={detail.tags} /></div>
			{/if}
			<div>
				<span class="text-grey3">Appears in ({detail.texts.length})</span>
				<ul class="mt-1 divide-y divide-taupe3">
					{#each detail.texts as t (t.id)}
						<li>
							<a href="/exejeeze?text={t.id}" class="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-taupe2">
								<Scroll width={18} height={18} class="shrink-0" />
								<span class="min-w-0 flex-1 truncate">{t.title}</span>
							</a>
						</li>
					{/each}
				</ul>
			</div>
			<div class="flex justify-end">
				<button type="button" onclick={() => dialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
			</div>
		</div>
	{/if}
</dialog>
