<script>
	import TagCredits from '#lib/components/TagCredits.svelte';
	import TagDetailModal from '#lib/components/TagDetailModal.svelte';
	import SortCaret from '#lib/components/admin/SortCaret.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { Hashtag, Scroll, MessageBubbleCaptions, Feather, ChessPawn, GlobeAlt2, Location, ProperSubset, Eraser } from '@boxicons/svelte';
	import { filterTags, freshTagView, linkCount } from '#lib/tagList.js';
	import IconButton from '#lib/components/IconButton.svelte';
	import RangeSlider from '#lib/components/RangeSlider.svelte';
	import { pageRows } from '#lib/listView.js';
	import Pager from '#lib/components/Pager.svelte';
	import Datum from '#lib/components/Datum.svelte';

	/**
	 * The profile's Tags tab: every tag the user has used, with the numbers of texts, commentaries and personae they have put it on,
	 * whether its scope is global or local, and the global sets it is in. The list can be searched by name, filtered by
	 * scope, set and those numbers, and sorted by any column. Clicking a tag opens everything about it; clicking one of
	 * its numbers runs `onshow`, to list those texts, personae or characters. `view` holds what is searched, filtered and sorted,
	 * so that it outlasts a visit to another tab, and `onrename` is run after a tag's name is changed.
	 *
	 * With `characters`, the list has a column of characters too (where there is a list of them to show).
	 *
	 * With `everyone` (the admin page; `'public'` for the search page, which leaves out private texts), the tags are those anyone has used, with everyone's uses of them.
	 *
	 * @type {{
	 *   tags: import('#lib/tagList.js').ListedTag[],
	 *   credits: { attribution: string | null, licenseUrl: string | null }[],
	 *   view: import('#lib/tagList.js').TagView,
	 *   onshow: (what: 'texts' | 'commentaries' | 'personae' | 'characters', tagId: string) => void,
	 *   onrename?: () => void,
	 *   everyone?: boolean | 'public',
	 *   characters?: boolean,
	 *   pageSize?: number,
	 *   side?: boolean,
	 *   narrow?: boolean
	 * }}
	 */
	let { tags, credits, view = $bindable(), onshow, onrename, everyone = false, characters = false, pageSize, side = false, narrow = false } = $props();

	/** @type {ReturnType<typeof TagDetailModal> | undefined} */
	let modal = $state();

	const shown = $derived(filterTags(tags, view));
	/** with `pageSize`, the list shows a page at a time */
	let page = $state(0);
	/** the filters in the side menu, apart from the search */
	const filtersSet = $derived(!!(view.scope || view.set) || view.measure !== 'all' || view.min !== null || view.max !== null);
	const mostLinks = $derived(Math.max(0, ...tags.map((t) => linkCount(t, view.measure))));
	const sets = $derived([...new Set(tags.flatMap((t) => t.sets))].sort());
	const filtered = $derived(
		!!(view.query || view.scope || view.set) || view.min !== null || view.max !== null
	);

	/** sorts by a column; again, the other way round. Numbers start with the most. */
	function sortBy(/** @type {import('#lib/tagList.js').TagView['sort']} */ column) {
		if (view.sort === column) view.down = !view.down;
		else {
			view.sort = column;
			view.down = column === 'texts' || column === 'commentaries' || column === 'personae' || column === 'characters';
		}
	}

	function clear() {
		const { sort, down } = view;
		view = { ...freshTagView(), sort, down };
	}

	const cols = $derived(
		(characters
			? 'grid grid-cols-[minmax(0,1fr)_4rem_7rem_5.5rem_6rem_5rem_minmax(0,1fr)]'
			: 'grid grid-cols-[minmax(0,1fr)_4rem_7rem_5.5rem_5rem_minmax(0,1fr)]') +
			' items-center gap-x-3 px-2'
	);
</script>

<!-- a column's heading, which sorts by it: an icon, with the column's name as its tooltip (or its label, in the menu symbolism that shows words) -->
{#snippet heading(
	/** @type {import('#lib/tagList.js').TagView['sort']} */ column,
	/** @type {string} */ label,
	/** @type {typeof Hashtag} */ Icon,
	end = false
)}
	<button
		type="button"
		onclick={() => sortBy(column)}
		use:tip={label}
		data-tip-place="below"
		aria-label="Sort by {label.toLowerCase()}{view.sort === column
			? view.down
				? ' (sorted downwards)'
				: ' (sorted upwards)'
			: ''}"
		class="inline-flex items-center rounded-md py-0.5 whitespace-nowrap hover:bg-taupe2 {end
			? 'justify-self-end'
			: 'justify-self-start'} {view.sort === column ? 'font-semibold text-dark' : ''}"
	>
		<Icon size="sm" class="text-inherit!" aria-hidden="true" /><span class="inline-flex w-4"
			>{#if view.sort === column}<SortCaret down={view.down} />{/if}</span
		>
	</button>
{/snippet}

<!-- one of a tag's numbers: a button listing what it counts, where there is anything -->
{#snippet number(
	/** @type {import('#lib/tagList.js').ListedTag} */ tag,
	/** @type {'texts' | 'commentaries' | 'personae' | 'characters'} */ what,
	/** @type {number} */ n
)}
	{#if n}
		<button
			type="button"
			onclick={(e) => {
				e.stopPropagation();
				onshow(what, tag.id);
			}}
			aria-label="Show {everyone ? '' : 'your '}{what} tagged {tag.name} ({n})"
			use:tip={`Show ${everyone ? 'the' : 'your'} ${what} with this tag`}
			data-tip-place="below"
			class="min-w-8 justify-self-end rounded-md px-2 py-0.5 text-right text-dark underline underline-offset-4 hover:bg-taupe3"
			>{n}</button
		>
	{:else}
		<span class="justify-self-end px-2 text-grey3">0</span>
	{/if}
{/snippet}

{#if tags.length}
<!-- with `side`, the filters are a vertical menu at the left of the search box and the list -->
<div class="flex gap-5">
	{#if side}
		<aside aria-label="Filters" class="flex w-48 shrink-0 flex-col gap-3 text-sm">
			<div class="flex justify-end"><IconButton icon={Eraser} label="Clear filters" disabled={!filtersSet} onclick={() => { view.scope = ''; view.set = ''; view.measure = 'all'; view.min = null; view.max = null; }} /></div>
			<label class="flex flex-col gap-1">
				<span class="text-grey3">Scope</span>
				<select bind:value={view.scope} class="w-full rounded-md px-2 py-1">
					<option value="">Any</option>
					<option value="global">Global</option>
					<option value="local">Local</option>
				</select>
			</label>
			<label class="flex flex-col gap-1">
				<span class="text-grey3">Set</span>
				<select bind:value={view.set} class="w-full rounded-md px-2 py-1">
					<option value="">Any</option>
					{#each sets as set (set)}<option value={set}>{set}</option>{/each}
				</select>
			</label>
			<div class="flex flex-col gap-1" role="group" aria-label="Number of links">
				<span class="text-grey3">Links to</span>
				<select bind:value={view.measure} aria-label="Links to" class="w-full rounded-md px-2 py-1">
					<option value="all">anything</option>
					<option value="texts">texts</option>
					<option value="commentaries">commentaries</option>
					<option value="personae">personae</option>
					{#if characters}<option value="characters">characters</option>{/if}
				</select>
				{#if mostLinks > 0}<RangeSlider min={0} max={mostLinks} lo={view.min === null ? '' : String(view.min)} hi={view.max === null ? '' : String(view.max)} label="Number of links" onchange={(a, b) => { view.min = a === '' ? null : Number(a); view.max = b === '' ? null : Number(b); }} />{/if}
				<input type="number" min="0" bind:value={view.min} aria-label="Fewest links" placeholder="Min" class="w-full rounded-md px-2 py-1" />
				<input type="number" min="0" bind:value={view.max} aria-label="Most links" placeholder="Max" class="w-full rounded-md px-2 py-1" />
			</div>
		</aside>
	{/if}
	<div class="min-w-0 flex-1">
	<div class="mb-3 flex flex-wrap items-center gap-2 text-sm">
		<input
			type="search"
			bind:value={view.query}
			aria-label="Search tags by name"
			placeholder="Search tags by name…"
			class="min-w-40 flex-1 rounded-md px-2 py-1"
		/>
		{#if !side}
		<select bind:value={view.scope} aria-label="Scope" class="rounded-md px-2 py-1">
			<option value="">Any scope</option>
			<option value="global">Global</option>
			<option value="local">Local</option>
		</select>
		<select bind:value={view.set} aria-label="Set" class="max-w-56 rounded-md px-2 py-1">
			<option value="">Any set</option>
			{#each sets as set (set)}<option value={set}>{set}</option>{/each}
		</select>
		<div class="flex flex-wrap items-center gap-2" role="group" aria-label="Number of links">
			<span class="text-grey3">Links to</span>
			<select bind:value={view.measure} aria-label="Links to" class="rounded-md px-2 py-1">
				<option value="all">anything</option>
				<option value="texts">texts</option>
				<option value="commentaries">commentaries</option>
				<option value="personae">personae</option>
				{#if characters}<option value="characters">characters</option>{/if}
			</select>
			<input
				type="number"
				min="0"
				bind:value={view.min}
				aria-label="Fewest links"
				placeholder="Min"
				class="w-18 rounded-md px-2 py-1"
			/>
			<span class="text-grey3">–</span>
			<input
				type="number"
				min="0"
				bind:value={view.max}
				aria-label="Most links"
				placeholder="Max"
				class="w-18 rounded-md px-2 py-1"
			/>
		</div>
		{/if}
	</div>
	<p class="mb-2 flex min-h-6 items-center gap-2 text-xs text-grey3">
		<span role="status"
			>{filtered ? `${shown.length} of ${tags.length}` : tags.length}
			{tags.length === 1 ? 'tag' : 'tags'}</span
		>
		{#if filtered}
			<button type="button" onclick={clear} class="rounded-md px-2 py-0.5 text-dark hover:bg-taupe2"
				>Clear search and filters</button
			>
		{/if}
	</p>
	<!-- a narrow window scrolls the list sideways -->
	<div class="overflow-x-auto">
		<div class="{characters ? 'min-w-[54rem]' : 'min-w-[48rem]'}">
			<div data-menu="row" class="{cols} [--label-size:var(--text-xs)] border-b border-taupe3 pb-1 text-xs text-grey3">
				{@render heading('name', 'Tag', Hashtag)}
				{@render heading('texts', 'Texts', Scroll, true)}
				{@render heading('commentaries', 'Commentaries', MessageBubbleCaptions, true)}
				{@render heading('personae', 'Personae', Feather, true)}
				{#if characters}{@render heading('characters', 'Characters', ChessPawn, true)}{/if}
				{@render heading('scope', 'Scope', GlobeAlt2)}
				{@render heading('set', 'Set', ProperSubset)}
			</div>
			<ul class="divide-y divide-taupe3 text-sm">
				{#each pageRows(shown, page, pageSize) as tag (tag.id)}
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
					<li
						onclick={() => modal?.open(tag.id)}
						class="{cols} min-h-10 cursor-pointer rounded-md py-1 hover:bg-taupe2"
					>
						<!-- the name opens the tag (the whole row does too, for the mouse) -->
						<button
							type="button"
							onclick={(e) => {
								e.stopPropagation();
								modal?.open(tag.id);
							}}
							class="min-w-0 py-0.5 text-left font-medium break-words text-dark">{tag.name}</button
						>
						{@render number(tag, 'texts', tag.textIds.length)}
						{@render number(tag, 'commentaries', tag.commentaryIds.length)}
						{@render number(tag, 'personae', tag.personaIds.length)}
						{#if characters}{@render number(tag, 'characters', tag.characterIds.length)}{/if}
						<Datum onfilter={narrow ? () => (view.scope = tag.sets.length ? 'global' : 'local') : undefined} label={tag.sets.length ? 'Global' : 'Local'} class="justify-self-start">
							<span class="flex" role="img" aria-label={tag.sets.length ? 'Global' : 'Local'} use:tip={tag.sets.length ? 'Global' : 'Local'} data-tip-place="below">
								{#if tag.sets.length}<GlobeAlt2 size="sm" class="text-grey3" aria-hidden="true" />{:else}<Location size="sm" class="text-grey3" aria-hidden="true" />{/if}
							</span>
						</Datum>
						<span class="text-xs break-words text-grey3">{#if tag.sets.length}{#each tag.sets as s, i (s)}<Datum onfilter={narrow ? () => (view.set = s) : undefined} label="set {s}">{s}</Datum>{i < tag.sets.length - 1 ? ', ' : ''}{/each}{:else}—{/if}</span>
					</li>
				{/each}
			</ul>
			{#if pageSize}<Pager total={shown.length} size={pageSize} bind:page resetKey={JSON.stringify(view)} />{/if}
			{#if !shown.length}
				<p class="px-2 py-3 text-sm text-grey3">We are sorry: no tags match.</p>
			{/if}
		</div>
	</div>
	{#if shown.some((t) => t.sets.length)}
		<div class="my-2"><TagCredits {credits} /></div>
	{/if}
	</div>
</div>
{:else}
	<p class="text-sm text-grey3">{everyone ? 'No tags have been used yet.' : 'You have not used any tags yet.'}</p>
{/if}

<TagDetailModal bind:this={modal} {onrename} {everyone} />
