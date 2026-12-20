<script>
	import { onMount } from 'svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { wordsOf, expandable } from '#lib/boxiconWords.js';

	/**
	 * A palette of icons to choose from: every Boxicons icon the app has (the installed @boxicons/svelte), and Tabler's and Lucide's (their packages' svg files),
	 * searched by name, tag and meaning and shown in each style they come in. Clicking one copies how to name it. The lists come from the server; Boxicons'
	 * components are loaded here when this tab is opened, but Tabler's and Lucide's drawings are fetched one at a time, only as they scroll into view.
	 * @typedef {{ set: 'boxicons' | 'tabler' | 'lucide', name: string, packs: string[], tags?: string[] }} Icon
	 */
	/** @type {Icon[]} */
	let icons = $state([]);
	/** @type {Record<string, any>} */
	let components = $state({});
	/** each word's keywords (`kw`, written by hand) and synonyms (`syn`, from Datamuse): see scripts/boxicon-keywords.mjs */
	/** @type {Record<string, { kw: string[], syn: string[] }>} */
	let related = $state({});
	let problem = $state('');
	let loading = $state(true);
	let query = $state('');
	/** '' shows each icon in its outline (or, for a brand, its brand) style */
	let style = $state('');
	/** '' shows every set */
	let library = $state('');
	let size = $state(28);
	/** how many of the found icons are shown: more are added as the end of the list scrolls into view */
	let count = $state(120);
	let copied = $state('');
	/** @type {HTMLElement | undefined} */
	let end = $state();

	onMount(async () => {
		try {
			const [res, more, all, keywords] = await Promise.all([fetch('/admin/icons'), fetch('/admin/icons/sets'), import('@boxicons/svelte'), import('#lib/boxiconKeywords.json')]);
			related = keywords.default;
			if (!res.ok || !more.ok) throw new Error(`The list of icons could not be read (${res.ok ? more.status : res.status}).`);
			/** @type {{ name: string, packs: string[] }[]} */
			const boxes = await res.json();
			icons = [...boxes.map((i) => ({ set: /** @type {const} */ ('boxicons'), ...i })), ...(await more.json())];
			components = all;
		} catch (err) {
			problem = err instanceof Error ? err.message : 'The icons could not be loaded.';
		}
		loading = false;
	});

	/** whether a term (maybe several words) has a word that starts with what was typed */
	const starts = (/** @type {string} */ term, /** @type {string} */ part) => term.split(' ').some((t) => t.startsWith(part));
	/**
	 * How well an icon answers each word typed, summed: 4 for a word of its name that starts with it, 2.5 for a name that merely contains it, 2 for a keyword of one of its words
	 * that starts with it (or, for Tabler and Lucide, a tag of the icon that does), 1 for a synonym that does; 0 for none (then the icon is left out). Stopwords (left, circle...) have no keywords, but are still found by name.
	 * A very short word is looked for in the name alone.
	 * @param {Icon} icon @param {string[]} parts
	 */
	function score(icon, parts) {
		const own = wordsOf(icon.name);
		const name = own.join(' ');
		let total = 0;
		for (const part of parts) {
			let best = own.some((w) => w.startsWith(part)) ? 4 : name.includes(part) ? 2.5 : 0;
			if (best < 4 && part.length >= 3) {
				for (const w of own) {
					const r = expandable(w) ? related[w] : undefined;
					if (!r) continue;
					if (r.kw.some((k) => starts(k, part))) best = Math.max(best, 2);
					else if (r.syn.some((k) => starts(k, part))) best = Math.max(best, 1);
				}
				if (icon.tags?.some((k) => starts(k.toLowerCase(), part))) best = Math.max(best, 2);
			}
			if (!best) return 0;
			total += best;
		}
		return total;
	}
	const found = $derived.by(() => {
		const parts = query.trim().toLowerCase().replace(/\s+/g, ' ').split(' ').filter(Boolean);
		const ok = icons.filter((i) => (!library || i.set === library) && (!style || i.packs.includes(style)));
		if (!parts.length) return ok;
		return ok
			.map((i) => ({ i, s: score(i, parts) }))
			.filter((x) => x.s)
			.sort((a, b) => b.s - a.s)
			.map((x) => x.i);
	});
	const shown = $derived(found.slice(0, count));
	// a new search starts from the top again; the end of the list scrolling into view adds more
	$effect(() => {
		query; style; library;
		count = 120;
	});
	$effect(() => {
		if (!end) return;
		const watcher = new IntersectionObserver((seen) => {
			if (seen.some((s) => s.isIntersecting)) count += 120;
		}, { rootMargin: '600px' });
		watcher.observe(end);
		return () => watcher.disconnect();
	});
	/** the style an icon is drawn in */
	const packOf = (/** @type {Icon} */ i) => (style && i.packs.includes(style) ? style : i.packs.includes('basic') ? 'basic' : i.packs[0]);

	const PREFIX = { boxicons: 'bx', tabler: 'tb', lucide: 'lu' };
	/** the shorthand for an icon, to name it in chat: its set's prefix (`bx-` Boxicons, `tb-` Tabler, `lu-` Lucide) and the name in kebab case (`bx-book-open` is BookOpen) */
	const nickname = (/** @type {Icon} */ i) => `${PREFIX[i.set]}-${i.name.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase()}`;
	/** an icon's identity, for keying: names repeat across sets */
	const idOf = (/** @type {Icon} */ i) => `${i.set}:${i.name}`;
	/** where a Tabler or Lucide drawing is fetched from, in the style being shown */
	const drawing = (/** @type {Icon} */ i) => `/admin/icons/svg/${i.set}/${i.name}?pack=${packOf(i) === 'filled' ? 'filled' : 'basic'}`;

	async function copy(/** @type {Icon} */ i) {
		const id = idOf(i);
		try {
			await navigator.clipboard.writeText(nickname(i));
			copied = id;
			setTimeout(() => (copied === id ? (copied = '') : null), 1500);
		} catch {
			copied = '';
		}
	}
</script>

{#if problem}
	<p role="alert" class="text-sm text-red-700">{problem}</p>
{:else if loading}
	<p class="text-sm text-grey3">Loading the icons…</p>
{:else}
	<div class="mb-3 flex flex-wrap items-center gap-2 text-sm">
		<input type="search" bind:value={query} aria-label="Search icons by name or meaning" placeholder="Search icons by name or meaning…" class="basis-full rounded-md px-2 py-1" />
		<label class="flex items-center gap-2"><span class="text-grey3">Set</span>
			<select bind:value={library} class="rounded-md px-2 py-1">
				<option value="">All sets</option>
				<option value="boxicons">Boxicons</option>
				<option value="tabler">Tabler</option>
				<option value="lucide">Lucide</option>
			</select>
		</label>
		<label class="flex items-center gap-2"><span class="text-grey3">Style</span>
			<select bind:value={style} class="rounded-md px-2 py-1">
				<option value="">Outline (and brands)</option>
				<option value="basic">Outline</option>
				<option value="filled">Filled</option>
				<option value="brands">Brands</option>
			</select>
		</label>
		<label class="flex items-center gap-2"><span class="text-grey3">Size</span>
			<select bind:value={size} class="rounded-md px-2 py-1">
				{#each [16, 20, 24, 28, 36, 48, 64] as s (s)}<option value={s}>{s}px</option>{/each}
			</select>
		</label>
	</div>
	<p class="mb-2 text-xs text-grey3" role="status">{query.trim() || style || library ? `${found.length} of ${icons.length}` : icons.length} icons. Click one to copy its shorthand (bx- Boxicons, tb- Tabler, lu- Lucide, then its name).</p>
	<ul class="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2">
		{#each shown as i (idOf(i))}
			{@const Icon = i.set === 'boxicons' ? components[i.name] : undefined}
			<li>
				<button type="button" onclick={() => copy(i)} use:tip={`${i.name} (${i.set}: ${i.packs.join(', ')})`} data-tip-place="below" class="flex h-full w-full flex-col items-center gap-1.5 rounded-md border border-taupe3 px-1 py-2 text-dark hover:bg-taupe2">
					<span class="flex h-16 items-center justify-center">{#if Icon}<Icon pack={packOf(i)} width={size} height={size} aria-hidden="true" />{:else if i.set !== 'boxicons'}<span aria-hidden="true" class="inline-block bg-current" style="width:{size}px;height:{size}px;-webkit-mask:url({drawing(i)}) center/contain no-repeat;mask:url({drawing(i)}) center/contain no-repeat"></span>{/if}</span>
					<span class="w-full truncate text-center text-xs {copied === idOf(i) ? 'font-semibold' : 'text-grey3'}">{copied === idOf(i) ? 'Copied' : nickname(i)}</span>
				</button>
			</li>
		{/each}
	</ul>
	{#if shown.length < found.length}<div bind:this={end} class="h-8" aria-hidden="true"></div>{/if}
	{#if !found.length}<p class="px-1 py-3 text-sm text-grey3">We are sorry: no icons match.</p>{/if}
{/if}
