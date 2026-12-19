<script>
	import { WindAlt, ArrowUpRightSquare, ArrowOutDownCircleHalf, GlassesAlt, Search, CaretUp, CaretDown, Scroll, ShapesAlt2, Calendar } from '@boxicons/svelte';
	import RainLoader from './RainLoader.svelte';
	import IconButton from './IconButton.svelte';
	import SearchSelect from './SearchSelect.svelte';
	import { sortRows, nextSort } from '#lib/sourceSort.js';
	import { sourceIcon, standInIcon } from '#lib/sourceIcons.js';
	import { groupSources } from '#lib/sourceGroups.js';
	import { formatSize } from '#lib/formatSize.js';
	import { formatYears } from '#lib/formatYears.js';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { combineTexts } from '#lib/utilities/combineTexts.js';
	import { searchMemory } from '#lib/searchMemory.js';
	import { onDestroy } from 'svelte';

	/** a press that started on the backdrop: only then does a click on it close the dialog (a text selection dragged out past the edge must not) */
	let pressedOnBackdrop = false;

	/** the most texts one batch may string together */
	const BATCH_LIMIT = 40;

	/**
	 * Find and import texts from open-access libraries. Open it by setting `open` to true.
	 * Any number of sources can be ticked to search at once; each result says which source it is from.
	 * Choosing a result downloads the text (through the server) and calls
	 * `onchoose({ title, markdown, details, notes })`, then closes (`details`: one entry of rights and publication information per text).
	 * Results can also be ticked: the ticked texts (numbered in the order they were ticked, across searches and
	 * sources) are downloaded one after another and strung together as the sections of one text.
	 * Below the search is a catalog of other places that do not welcome automated access:
	 * each one is only described and linked to its own instructions.
	 *
	 * With `inline` it is not a dialog but the same search laid out in the page (a tab of the Search page): always open, with no
	 * title or close button, and it stays after a text is chosen. Each result then has a Preview button beside Import, and
	 * `onchoose` is told which was pressed (a dialog only ever imports).
	 *
	 * `unready`, if given, is asked before anything is downloaded: a reason (shown instead) means nothing can be chosen now.
	 *
	 * @type {{ open?: boolean, inline?: boolean, unready?: () => string, onchoose?: (t: { title: string, markdown: string, details: Record<string, string>[], notes: string[] }, how: 'import' | 'preview') => void | Promise<void> }}
	 */
	let { open = $bindable(false), inline = false, unready, onchoose } = $props();

	/** the inline search is remembered when the page is left, and found again on return (see searchMemory.js) */
	const was = inline ? searchMemory.outside : null;

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	/** @type {any[] | null} */
	let sources = $state(was?.sources ?? null);
	/** @type {any[]} */
	let human = $state(was?.human ?? []);
	/** the ids of the sources being searched */
	/** @type {string[]} */
	let chosen = $state(was?.chosen ?? []);
	/** show only the sources whose texts come with real sections (headings), not just paragraphs */
	let structuredOnly = $state(was?.structuredOnly ?? false);
	/** leave out single chapters and parts of a work (for sources that list them) */
	let wholeOnly = $state(was?.wholeOnly ?? false);
	/** narrow the results of sources that know their texts' languages to one language ('' for any) */
	let language = $state(was?.language ?? '');
	/** narrow every source's results to these years ('' for no limit); a source that can search by date is asked to, and results that carry a date are kept or dropped by it */
	let yearFrom = $state(was?.yearFrom ?? '');
	let yearTo = $state(was?.yearTo ?? '');
	/** each such source's languages, loaded when it is first ticked */
	/** @type {Record<string, { language: string, texts: number }[]>} */
	let languagesOf = $state(was?.languagesOf ?? {});
	/** only sources with texts in this language can be chosen ('' for any) */
	let sourceLanguage = $state(was?.sourceLanguage ?? '');
	/** how the source list is sorted; null for its own order, by category as grouped */
	let sort = $state(/** @type {import('#lib/sourceSort.js').Sort} */ (was?.sort ?? null));
	/** the source list's columns that can be sorted, in the order shown */
	const sortable = /** @type {const} */ ([{ by: 'category', icon: ShapesAlt2 }, { by: 'years', icon: Calendar }, { by: 'size', icon: Scroll }]);
	/** the ticked texts, in the order they were ticked */
	/** @type {{ source: string, sourceName: string, id: string, title: string }[]} */
	let picked = $state(was?.picked ?? []);
	/** progress of a batch import: how many are done, or null when none is running */
	/** @type {number | null} */
	let batchDone = $state(null);
	let query = $state(was?.query ?? '');
	/** @type {{ source: string, sourceName: string, id: string, title: string, author: string | null, detail: string, url: string, tooBig?: boolean }[] | null} */
	let results = $state(was?.results ?? null);
	let searching = $state(false);
	/** the id of the result being downloaded */
	let importing = $state('');
	/** which button started the download in progress */
	/** @type {'import' | 'preview'} */
	let how = $state('import');
	let message = $state('');
	/** a search answer that is guidance, not a failure (the source has nothing at that address): shown calmly, not in red */
	let notice = $state('');

	/** a download is under way, so the dialog is locked */
	const busy = $derived(!!importing || batchDone !== null);
	const shown = $derived(sources?.filter((s) => !structuredOnly || s.structured) ?? []);
	/** each source by its id, for the usage policy shown with its results */
	const sourceById = $derived(new Map((sources ?? []).map((s) => [s.id, s])));
	const pickedIndex = $derived(new Map(picked.map((p, i) => [`${p.source}\u0000${p.id}`, i])));
	/** the sources a search goes to: ticked, shown, and switched on */
	/** the sources the last search went to: the ticked sources filter its results, and a source ticked since has none until it is searched */
	let searchedIds = $state(/** @type {string[]} */ (was?.searchedIds ?? []));
	/** the results of the sources that are ticked and that the filter leaves shown */
	const visible = $derived(results?.filter((r) => chosen.includes(r.source) && shown.some((s) => s.id === r.source)) ?? null);
	/** whether a source has texts in the language asked for @param {{ languages?: string[] }} s */
	const passes = (s) => !sourceLanguage || !!s.languages?.includes(sourceLanguage);
	/** whether a source can be chosen: switched on, and passing the language filter @param {{ available: boolean, languages?: string[] }} s */
	const usable = (s) => s.available && passes(s);
	/** every language any source has, alphabetically */
	const sourceLanguages = $derived([...new Set((sources ?? []).flatMap((s) => s.languages ?? []))].sort((a, b) => a.localeCompare(b, 'en')).map((l) => ({ value: l, name: l })));
	const active = $derived(shown.filter((s) => usable(s) && chosen.includes(s.id)));
	const unavailable = $derived(shown.filter((s) => !s.available));
	/** the ticked sources that can be narrowed by language, and the languages they have between them */
	const byLanguage = $derived(active.filter((s) => s.byLanguage));
	const languageChoices = $derived(
		[...byLanguage.reduce((all, s) => { for (const l of languagesOf[s.id] ?? []) all.set(l.language, (all.get(l.language) ?? 0) + l.texts); return all; }, new Map())].map(([name, texts]) => ({ language: name, texts })).sort((a, b) => b.texts - a.texts)
	);

	$effect(() => {
		for (const s of byLanguage) if (!languagesOf[s.id]) loadLanguages(s.id);
	});

	/** what a source is called on the page: its nickname where it has one @param {{ name: string, nickname?: string }} s */
	const short = (s) => s.nickname ?? s.name;

	/** @param {string} id */
	async function loadLanguages(id) {
		languagesOf[id] = [];
		try {
			const res = await fetch(`/api/sources/${id}/languages`);
			if (res.ok) languagesOf[id] = (await res.json()).languages;
			else delete languagesOf[id];
		} catch {
			delete languagesOf[id];
		}
	}

	/** After a filter of the source list changes: ticked sources it hides or inactivates are dropped (none is ticked in their place). */
	function refit() {
		chosen = chosen.filter((id) => shown.some((s) => s.id === id && passes(s)));
		message = '';
		notice = '';
	}

	$effect(() => {
		if (inline) {
			if (!sources) loadSources();
		} else if (open && dialogEl && !dialogEl.open) {
			dialogEl.showModal();
			if (!sources) loadSources();
		}
	});

	async function loadSources() {
		message = '';
		notice = '';
		try {
			const res = await fetch('/api/sources');
			if (!res.ok) throw new Error(`${res.status}`);
			const data = await res.json();
			sources = data.open;
			human = data.human;
			chosen = [];
		} catch {
			sources = [];
			message = 'Could not load the list of sources.';
		}
	}

	onDestroy(() => {
		if (inline) searchMemory.outside = $state.snapshot({ sources, human, chosen, sourceLanguage, sort, structuredOnly, wholeOnly, language, yearFrom, yearTo, languagesOf, picked, query, results, searchedIds, showOthers });
	});

	/** the main pane shows the libraries exegeezer does not fetch from, in place of the search */
	let showOthers = $state(was?.showOthers ?? false);

	/** A plain click moves the choice to that source alone; cmd/ctrl+click adds or drops it from the choice (none is chosen to begin with, and the search waits until one is). @param {string} id @param {MouseEvent} e */
	function toggleSource(id, e) {
		showOthers = false;
		if (e.metaKey || e.ctrlKey) {
			if (chosen.includes(id)) {
				chosen = chosen.filter((c) => c !== id);
			} else chosen = [...chosen, id];
		} else chosen = [id];
		message = '';
		notice = '';
	}

	const groups = $derived(groupSources(shown));
	/** the source list's rows, each with its category, in the order chosen */
	const rows = $derived(sortRows(groups.flatMap((g) => g.sources.map((s) => ({ s, g }))), sort));

	/** A group's heading, like a source: a plain click chooses just that group's sources, cmd/ctrl+click adds them or, when all are already chosen, takes them away. @param {{ sources: { id: string, available: boolean, languages?: string[] }[] }} g @param {MouseEvent} e */
	function toggleGroup(g, e) {
		const ids = g.sources.filter(usable).map((s) => s.id);
		if (!ids.length) return;
		showOthers = false;
		if (e.metaKey || e.ctrlKey) chosen = ids.every((id) => chosen.includes(id)) ? chosen.filter((c) => !ids.includes(c)) : [...new Set([...chosen, ...ids])];
		else chosen = ids;
		message = '';
		notice = '';
	}

	/** every source is chosen, or, when every one already is, none */
	const allChosen = $derived(shown.filter(usable).every((s) => chosen.includes(s.id)));

	function chooseAll() {
		showOthers = false;
		chosen = allChosen ? [] : shown.filter(usable).map((s) => s.id);
		message = '';
		notice = '';
	}

	/** @param {Response} res */
	async function failure(res) {
		const body = await res.json().catch(() => null);
		return body?.message ?? `Something went wrong (${res.status}).`;
	}

	/** @param {SubmitEvent} e */
	async function search(e) {
		e.preventDefault();
		if (!active.length || !query.trim() || searching) return;
		searching = true;
		message = '';
		notice = '';
		results = null;
		const q = encodeURIComponent(query.trim());
		const answers = await Promise.all(
			active.map(async (src) => {
				try {
					const res = await fetch(`/api/sources/${src.id}/search?q=${q}${wholeOnly ? '&whole=1' : ''}${language && src.byLanguage ? `&language=${encodeURIComponent(language)}` : ''}${yearFrom !== '' ? `&from=${encodeURIComponent(yearFrom)}` : ''}${yearTo !== '' ? `&to=${encodeURIComponent(yearTo)}` : ''}`);
					if (!res.ok) return { src, error: await failure(res), soft: res.status === 404, list: [] };
					const list = (await res.json()).results.map((/** @type {any} */ r) => ({ ...r, source: src.id, sourceName: short(src) }));
					return { src, error: '', list };
				} catch {
					return { src, error: 'Could not reach the server.', list: [] };
				}
			})
		);
		// one from each source in turn, so the best of every source is near the top
		/** @type {NonNullable<typeof results>} */
		const merged = [];
		for (let i = 0; answers.some((a) => i < a.list.length); i++) for (const a of answers) if (i < a.list.length) merged.push(a.list[i]);
		results = merged;
		searchedIds = answers.map((a) => a.src.id);
		const word = (/** @type {{ src: { name: string }, error: string }} */ a) => `${short(a.src)}: ${a.error}`;
		const failed = answers.filter((a) => a.error && !('soft' in a && a.soft)).map(word);
		// with years asked for, results that carry no date could not be narrowed: say which sources they came from
		const undated = yearFrom === '' && yearTo === '' ? [] : answers.filter((a) => a.list.some((/** @type {any} */ r) => !r.years)).map((a) => short(a.src));
		notice = [...answers.filter((a) => a.error && 'soft' in a && a.soft).map(word), ...(undated.length ? [`Some results from ${undated.join(', ')} have no date, so the years do not narrow them.`] : [])].join(' ');
		message = failed.length ? failed.join(' ') : '';
		searching = false;
	}

	/** @param {{ source: string, sourceName: string, id: string, title: string }} r */
	function togglePick(r) {
		const key = `${r.source}\u0000${r.id}`;
		if (pickedIndex.has(key)) picked = picked.filter((p) => `${p.source}\u0000${p.id}` !== key);
		else if (picked.length < BATCH_LIMIT) picked = [...picked, { source: r.source, sourceName: r.sourceName, id: r.id, title: r.title }];
		else message = `A batch can hold up to ${BATCH_LIMIT} texts.`;
	}

	/** Download every ticked text, one after another, and hand them over as one text. */
	async function importPicked(/** @type {'import' | 'preview'} */ mode = 'import') {
		if (importing || batchDone !== null || !picked.length) return;
		message = unready?.() ?? '';
		if (message) return;
		notice = '';
		how = mode;
		batchDone = 0;
		/** @type {{ title: string, markdown: string, details: Record<string, string>, notes: string[] }[]} */
		const texts = [];
		try {
			for (const p of picked) {
				const res = await fetch(`/api/sources/${p.source}/text?id=${encodeURIComponent(p.id)}`);
				if (!res.ok) return void (message = `${p.title}: ${await failure(res)} Nothing was imported; remove it from the selection to go on.`);
				texts.push(await res.json());
				batchDone = texts.length;
			}
			const whole = combineTexts(texts);
			const notes = [...new Set(texts.flatMap((t) => t.notes ?? []))];
			picked = [];
			dialogEl?.close();
			await onchoose?.({ title: whole.title, markdown: whole.markdown, details: whole.details, notes }, mode);
		} catch {
			message = 'Could not reach the server.';
		} finally {
			batchDone = null;
		}
	}

	/** @param {{ source: string, id: string }} r @param {'import' | 'preview'} [mode] */
	async function importText(r, mode = 'import') {
		if (importing) return;
		message = unready?.() ?? '';
		if (message) return;
		importing = `${r.source}\u0000${r.id}`;
		how = mode;
		notice = '';
		try {
			const res = await fetch(`/api/sources/${r.source}/text?id=${encodeURIComponent(r.id)}`);
			if (!res.ok) return void (message = await failure(res));
			const text = await res.json();
			dialogEl?.close();
			await onchoose?.({ title: text.title, markdown: text.markdown, details: [text.details], notes: text.notes ?? [] }, mode);
		} catch {
			message = 'Could not reach the server.';
		} finally {
			importing = '';
		}
	}
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- every link here leaves the app for an outside site -->
<!-- a source's usage policy: a link to its own page on how its texts may be used, or a note where it publishes none -->
{#snippet policy(/** @type {{ name: string, policy?: { label: string, url: string }, policyNote?: string }} */ s)}
	{#if s.policy}<a href={s.policy.url} target="_blank" rel="noopener noreferrer" aria-label="{s.name}: {s.policy.label} (usage policy)" class="underline">Usage policy: {s.policy.label}</a>{:else if s.policyNote}<span>{s.policyNote}</span>{/if}
{/snippet}
<!-- a source's icon (or a stand-in, or a blank of the same size) -->
{#snippet mark(/** @type {{ id: string }} */ s, /** @type {number} */ size = 16)}
	{#if sourceIcon(s.id)}<img src={sourceIcon(s.id, size > 32)} alt="" width={size} height={size} style="width: {size}px; height: {size}px" class="shrink-0" />{:else if standInIcon(s.id)}{@const Stand = standInIcon(s.id).icon}<Stand width={size} height={size} fill={standInIcon(s.id).color} class="shrink-0" aria-hidden="true" />{:else}<span class="shrink-0" style="width: {size}px; height: {size}px"></span>{/if}
{/snippet}
<!-- a source's name as shown: a nickname has the full name in its tooltip -->
{#snippet named(/** @type {{ name: string, nickname?: string, fullName?: string }} */ s)}
	{#if s.nickname}<span use:tip={s.fullName ?? s.name} data-tip-place="below">{s.nickname}</span>{:else}{s.name}{/if}
{/snippet}
{#snippet panel()}
	<!-- while a text downloads (some take many seconds) nothing else can be done: inert blocks the mouse and the keyboard, and the dialog cannot be closed -->
	<div inert={busy} class="flex min-h-0 flex-1 flex-col">
	{#if !inline}
		<div class="flex shrink-0 items-center justify-between gap-2">
			<h2 class="text-base font-semibold">Import from open libraries</h2>
			<button onclick={() => dialogEl?.close()} aria-label="Close" class="rounded-md px-2 py-1 text-lg leading-none hover:bg-taupe2">×</button>
		</div>
	{/if}

	<div class="mt-3 flex min-h-0 flex-1 gap-10">
	{#if sources !== null}
		<div class="flex w-1/3 shrink-0 flex-col items-stretch gap-0.5 overflow-y-auto no-scrollbar">
			<div class="mb-2 flex flex-col gap-1">
			<label class="flex items-start gap-1.5 px-1 text-xs">
				<input type="checkbox" class="mt-0.5 shrink-0" bind:checked={structuredOnly} onchange={refit} />
				Structured text only
			</label>
			<label class="flex items-start gap-1.5 px-1 text-xs">
				<input type="checkbox" class="mt-0.5 shrink-0" bind:checked={wholeOnly} />
				Full text only
			</label>
			<SearchSelect options={sourceLanguages} value={sourceLanguage} label="Language" anyLabel="Any language" limit={Infinity} onchange={(v) => ((sourceLanguage = v), refit())} />
			</div>
			<div class="flex flex-col items-stretch gap-0.5" role="group" aria-label="Sources to search">
			<!-- one row for each source: what it is, its category (which chooses all the sources of that category), the estimated years of its texts and its size -->
			<table class="w-full border-separate border-spacing-x-0 border-spacing-y-0.5">
				<thead>
					<!-- no headings in words: each sortable column has its icon over it, which sorts, with a caret beside it while it does -->
					<tr>
						<td></td>
						{#each sortable as { by, icon } (by)}
							<td class="p-0 text-right whitespace-nowrap">
								<span class="inline-flex items-center justify-end">
									{#if sort?.by === by}{@const Caret = sort.up ? CaretUp : CaretDown}<Caret width={12} height={12} class="shrink-0 text-taupe4" aria-hidden="true" />{/if}
									<IconButton {icon} label="Sort by {by}{sort?.by === by ? (sort.up ? ', ascending' : ', descending') : ''}" size={16} place="below" class={sort?.by === by ? 'bg-taupe2' : ''} onclick={() => (sort = nextSort(sort, by))} />
								</span>
							</td>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each rows as { s, g } (s.id)}
						{@const members = g.sources.filter(usable)}
						{@const all = members.length > 0 && members.every((m) => chosen.includes(m.id))}
							{@const on = chosen.includes(s.id) && usable(s) && !showOthers}
							<tr class="{on ? 'bg-taupe2' : ''} {usable(s) ? '' : 'opacity-50'} *:border-y {on ? '*:border-accent' : '*:border-transparent'}">
								<td class="rounded-l-md border-l p-0">
									<button onclick={(e) => toggleSource(s.id, e)} disabled={!usable(s)} aria-pressed={chosen.includes(s.id)} class="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm {on ? 'font-medium' : 'hover:bg-taupe2'} disabled:cursor-not-allowed disabled:hover:bg-transparent">
										{@render mark(s)}<span class="min-w-0">{@render named(s)}</span>
									</button>
								</td>
								<td class="w-px p-0 text-right whitespace-nowrap">
									<button onclick={(e) => toggleGroup(g, e)} disabled={!members.length} aria-pressed={all && !showOthers} aria-label="{g.name}: choose this category" class="rounded-md px-0.5 py-1 text-xs lowercase text-taupe4 hover:bg-taupe2 disabled:cursor-not-allowed">{g.name}</button>
								</td>
								<td class="w-px py-0 pl-0 text-right text-[11px] tabular-nums whitespace-nowrap text-taupe4">{s.years ? formatYears(s.years) : ''}</td>
								<td class="w-px rounded-r-md border-r py-0 pr-1.5 pl-1 text-right text-xs tabular-nums whitespace-nowrap text-taupe4">{s.size === undefined ? '' : formatSize(s.size)}</td>
							</tr>
					{/each}
				</tbody>
			</table>
			{#if shown.filter(usable).length > 1}
				<button onclick={chooseAll} class="self-start rounded-md px-2 py-1 text-xs underline hover:bg-taupe2">{allChosen ? 'None' : 'All'}</button>
			{/if}
			{#if human.length}
				<button onclick={() => (showOthers = true)} aria-pressed={showOthers} class="mt-2 flex items-center gap-1.5 rounded-md border px-3 py-1 text-left text-sm {showOthers ? 'border-accent bg-taupe2 font-medium' : 'border-taupe3 hover:bg-taupe2'}"><WindAlt width={16} height={16} class="shrink-0" aria-hidden="true" />Other Resources</button>
			{/if}
			</div>
		</div>

	{/if}
	{#if showOthers}
		<div class="min-h-0 min-w-0 flex-1 overflow-y-auto no-scrollbar">
			<h3 class="text-sm font-medium">Other Resources</h3>
				<p class="mt-1 text-xs text-taupe4">
					These libraries ask for human visitors, need a key or login, or have no public API, so exegeezer does not fetch from them. Download a text there by hand, following their own instructions, then load the file with Browse Computer.
				</p>
				<ul class="mt-3 space-y-3">
					{#each human as h (h.id)}
						<li class="text-sm">
							<a href={h.homepage} target="_blank" rel="noopener noreferrer" class="font-medium underline">{h.name}</a>
							<span class="text-xs text-taupe4"> · {h.kind}</span>
							<p class="text-xs">{h.description}</p>
							<p class="text-xs text-taupe4">{h.why}</p>
							{#if h.policy}<p class="text-xs">{@render policy(h)}</p>{/if}
							<p class="mt-0.5 text-xs">
								{#each h.instructions as ins, i (ins.url)}{i ? ' · ' : ''}<a href={ins.url} target="_blank" rel="noopener noreferrer" class="underline">{ins.label}</a>{/each}
							</p>
						</li>
					{/each}
				</ul>
		</div>
	{:else}
	<!-- in the page the whole column scrolls (the notes on many chosen sources would leave a list of its own no room); in the dialog only the results do -->
	<div class="flex min-h-0 min-w-0 flex-1 flex-col {inline ? 'overflow-y-auto no-scrollbar px-1 *:shrink-0' : ''}">
	{#if sources === null}
		<p class="text-sm text-taupe4">Loading…</p>
	{:else}
		{#each unavailable as u (u.id)}
			<p class="mt-2 shrink-0 text-xs text-red-700">{u.unavailableReason}</p>
		{/each}

		<!-- just the icons of the chosen sources, side by side -->
		{#if active.length}
			<div role="list" aria-label="Chosen sources" class="flex shrink-0 flex-wrap items-center gap-3">
				{#each active as s (s.id)}
					<span role="listitem" use:tip={s.fullName ?? s.name} data-tip-place="below" class="inline-flex items-center justify-center rounded-md">{@render mark(s, 50)}</span>
				{/each}
			</div>
		{/if}
		{#if active.length === 1}
			<blockquote class="mt-3 shrink-0 text-base text-taupe4">
				{active[0].kind}. {active[0].description}
				<a href={active[0].homepage} target="_blank" rel="noopener noreferrer" class="underline">Visit</a>
				·
				<a href={active[0].docs} target="_blank" rel="noopener noreferrer" class="underline">How its access works</a>
				·
				{@render policy(active[0])}
			</blockquote>
		{:else if active.length > 1}
			<!-- every chosen source's short note, each beside its name (the full one shows when a single source is chosen); a result shows which source it is from -->
			<table class="mt-3 w-full shrink-0 border-separate border-spacing-y-3 text-base text-taupe4">
				<tbody>
					{#each active as s (s.id)}
						<tr>
							<th scope="row" class="w-px whitespace-nowrap py-0 pr-4 text-left align-top font-normal text-dark">
								<span class="inline-flex items-center gap-1.5">{@render mark(s)}{@render named(s)}</span>
							</th>
							<td class="p-0 align-top">
								<blockquote>
									{s.brief}
									<a href={s.homepage} target="_blank" rel="noopener noreferrer" class="underline">Visit</a>
									·
									<a href={s.docs} target="_blank" rel="noopener noreferrer" class="underline">How its access works</a>
									·
									{@render policy(s)}
								</blockquote>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
		{#if !active.length}
			<!-- no source is chosen at first: the search is there but inactive until one is -->
			<p class="shrink-0 text-base text-taupe4">Choose a source from the list to search it. Hold cmd or ctrl to choose several.</p>
		{/if}
		<div aria-hidden="true" class="wisp mt-4"></div>
		<form onsubmit={search} class="mt-4 flex shrink-0 gap-3">
			<input type="search" bind:value={query} disabled={!active.length} placeholder={active.length === 1 ? active[0].searchHint : active.length ? 'Title, author or topic' : 'Choose a source first'} aria-label={active.length ? `Search ${active.map(short).join(', ')}` : 'Search (choose a source first)'} class="min-w-0 flex-1 rounded-md px-3 py-2 text-base disabled:cursor-not-allowed disabled:opacity-50" />
			<IconButton type="submit" icon={Search} variant="primary" label="Search" disabled={!active.length || searching || !query.trim()} />
		</form>
		{#if active.length}
			<div class="mt-3 flex shrink-0 flex-wrap items-center gap-2 text-sm">
				Years
				<label class="flex items-center gap-1">from <input type="number" bind:value={yearFrom} min="1" max="2100" placeholder="any year" aria-label="From year" class="w-24 rounded-md px-2 py-1 text-sm" /></label>
				<label class="flex items-center gap-1">to <input type="number" bind:value={yearTo} min="1" max="2100" placeholder="any year" aria-label="To year" class="w-24 rounded-md px-2 py-1 text-sm" /></label>
			</div>
		{/if}
		{#if byLanguage.length && languageChoices.length}
			<label class="mt-3 flex shrink-0 flex-wrap items-center gap-2 text-sm">
				Language ({#each byLanguage as s, i (s.id)}{i ? ', ' : ''}{@render named(s)}{/each})
				<select bind:value={language} class="rounded-md px-2 py-1 text-sm">
					<option value="">Any</option>
					{#each languageChoices as l (l.language)}<option value={l.language}>{l.language} ({l.texts.toLocaleString('en-US')})</option>{/each}
				</select>
			</label>
		{/if}
	{/if}

	<!-- outside the scrolling list, or held at the top of the scrolling column, so a failure is seen even when the results are scrolled down -->
	<div class={inline ? 'sticky top-0 z-[1] bg-taupe1' : 'contents'}>
	{#if picked.length}
		<div class="mt-3 shrink-0 rounded-md border border-taupe2 p-2">
			<div class="flex items-center justify-between gap-2">
				<span class="text-xs font-medium">{picked.length} selected, to be strung together in this order</span>
				<span class="flex gap-2">
					<button onclick={() => (picked = [])} disabled={batchDone !== null} class="rounded-md px-2 py-1 text-xs hover:bg-taupe2 disabled:opacity-50">Clear</button>
					{#if inline}
						<IconButton icon={GlassesAlt} variant="outline" label="Preview as one text" onclick={() => importPicked('preview')} disabled={batchDone !== null || !!importing} />
					{/if}
					<IconButton icon={ArrowOutDownCircleHalf} variant="outline" label="Import {picked.length} as one text" onclick={() => importPicked('import')} disabled={batchDone !== null || !!importing} />
				</span>
			</div>
			<ol class="mt-1 max-h-24 list-inside list-decimal overflow-y-auto text-xs text-taupe4">
				{#each picked as p (`${p.source}\u0000${p.id}`)}
					<li>
						{p.title}
						<span class="opacity-70">({#if sourceById.get(p.source)}{@render named(sourceById.get(p.source))}{:else}{p.sourceName}{/if})</span>
						<button onclick={() => (picked = picked.filter((q) => q !== p))} disabled={batchDone !== null} aria-label="Remove {p.title} from the selection" class="rounded px-1 hover:bg-taupe2">×</button>
					</li>
				{/each}
			</ol>
		</div>
	{/if}

	{#if notice}<p class="mt-3 shrink-0 rounded-md bg-taupe2 px-3 py-2 text-sm">{notice}</p>{/if}
	{#if message}<p role="alert" class="mt-3 shrink-0 text-sm text-taupe4">{message}</p>{/if}
	</div>

	<div class="mt-3 {inline ? '' : 'min-h-0 flex-1 overflow-y-auto'}">
		{#if results && active.some((a) => !searchedIds.includes(a.id))}
			<p class="py-1 text-xs text-taupe4">{#each active.filter((a) => !searchedIds.includes(a.id)) as a, i (a.id)}{i ? ', ' : ''}{@render named(a)}{/each} not searched yet: press Search to include {active.filter((a) => !searchedIds.includes(a.id)).length === 1 ? 'it' : 'them'}.</p>
		{/if}
		{#if visible && !visible.length && !message && !notice}
			<p class="px-1 py-3 text-sm text-grey3">{results?.length ? 'Apologies, chosen filters winnowed results to nothing. Please change them.' : 'We are sorry: nothing was found. Please try other words.'}</p>
		{:else if visible?.length}
			<ul class="divide-y divide-taupe2">
				{#each visible as r (`${r.source}\u0000${r.id}`)}
					{@const at = pickedIndex.get(`${r.source}\u0000${r.id}`)}
					<li class="flex items-center gap-2 py-2">
						<input type="checkbox" checked={at !== undefined} disabled={r.tooBig} onchange={() => togglePick(r)} aria-label="Select {r.title} for a batch" />
						<span class="w-5 shrink-0 text-center text-xs font-medium text-taupe4">{at !== undefined ? at + 1 : ''}</span>
						<div class="min-w-0 flex-1">
							<!-- a long title (early books run to hundreds of characters) is read whole in the tooltip -->
							<div class="truncate text-sm font-medium" use:tip={r.title}>{r.title}</div>
							<div class="truncate text-xs text-taupe4">{[r.author, r.detail].filter(Boolean).join(' · ')}</div>
							<!-- what may be done with the text: the source's own word on it -->
							{#if sourceById.get(r.source)}<div class="truncate text-xs text-taupe4">{@render policy(sourceById.get(r.source))}</div>{/if}
						</div>
						<span class="shrink-0 rounded bg-taupe2 px-1.5 py-0.5 text-[10px]">{#if sourceById.get(r.source)}{@render named(sourceById.get(r.source))}{:else}{r.sourceName}{/if}</span>
						<a href={r.url} target="_blank" rel="noopener noreferrer" aria-label="Open {r.title} on {r.sourceName}" class="rounded-md p-1 hover:bg-taupe2"><ArrowUpRightSquare width={16} height={16} /></a>
						<!-- while texts are ticked, the selection's own button is the only way in: a row's Import would bring just that row and drop the rest -->
						{#if !picked.length}
							<IconButton icon={ArrowOutDownCircleHalf} variant="outline" label="Import" onclick={() => importText(r, 'import')} disabled={!!importing || batchDone !== null || r.tooBig} />
							{#if inline}
								<IconButton icon={GlassesAlt} variant="outline" label="Preview" onclick={() => importText(r, 'preview')} disabled={!!importing || batchDone !== null || r.tooBig} />
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

	</div>
	</div>
	{/if}
	</div>
	</div>

	{#if busy}
		<div role="status" aria-live="polite" class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-lg bg-taupe1/85 text-center">
			<span class="text-accent"><RainLoader size={72} /></span>
			<p class="text-sm font-medium">
				{batchDone !== null ? `${how === 'preview' ? 'Previewing' : 'Importing'} text ${Math.min(batchDone + 1, picked.length)} of ${picked.length}…` : how === 'preview' ? 'Previewing…' : 'Importing…'}
			</p>
			<p class="max-w-xs text-xs text-taupe4">Long works can take half a minute. Please wait.</p>
		</div>
	{/if}
{/snippet}
{#if inline}
	<div class="relative flex min-h-0 flex-1 flex-col">
		{@render panel()}
	</div>
{:else}
<dialog
	bind:this={dialogEl}
	onclose={() => (open = false)}
	oncancel={(e) => busy && e.preventDefault()}
	onpointerdown={(e) => (pressedOnBackdrop = e.target === dialogEl)}
	onclick={(e) => e.target === dialogEl && pressedOnBackdrop && !busy && dialogEl?.close()}
	class="m-auto h-[80vh] w-[min(92vw,48rem)] overflow-hidden rounded-lg border border-taupe2 bg-taupe1 p-4 text-dark backdrop:bg-black/40 open:flex open:flex-col"
>
	{@render panel()}
</dialog>
{/if}
