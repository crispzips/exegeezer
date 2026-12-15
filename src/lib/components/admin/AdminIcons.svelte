<script>
	import { onMount } from 'svelte';
	import Pager from '#lib/components/Pager.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { wordsOf, expandable } from '#lib/boxiconWords.js';

	/**
	 * Every Boxicons icon the app has (the installed @boxicons/svelte), to be searched by name and shown in each style it comes in. Clicking one
	 * copies how to use it. The list comes from the server (which reads the package); the icons themselves are loaded here only when this tab is opened.
	 */
	/** @type {{ name: string, packs: string[] }[]} */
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
	let size = $state(28);
	let page = $state(0);
	let copied = $state('');
	const PAGE = 240;

	onMount(async () => {
		try {
			const [res, all, keywords] = await Promise.all([fetch('/admin/icons'), import('@boxicons/svelte'), import('#lib/boxiconKeywords.json')]);
			related = keywords.default;
			if (!res.ok) throw new Error(`The list of icons could not be read (${res.status}).`);
			icons = await res.json();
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
	 * that starts with it, 1 for a synonym that does; 0 for none (then the icon is left out). Stopwords (left, circle...) have no keywords, but are still found by name.
	 * A very short word is looked for in the name alone.
	 * @param {{ name: string }} icon @param {string[]} parts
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
			}
			if (!best) return 0;
			total += best;
		}
		return total;
	}
	const found = $derived.by(() => {
		const parts = query.trim().toLowerCase().replace(/\s+/g, ' ').split(' ').filter(Boolean);
		const ok = icons.filter((i) => !style || i.packs.includes(style));
		if (!parts.length) return ok;
		return ok
			.map((i) => ({ i, s: score(i, parts) }))
			.filter((x) => x.s)
			.sort((a, b) => b.s - a.s)
			.map((x) => x.i);
	});
	const shown = $derived(found.slice(page * PAGE, (page + 1) * PAGE));
	/** the style an icon is drawn in */
	const packOf = (/** @type {{ packs: string[] }} */ i) => (style && i.packs.includes(style) ? style : i.packs.includes('basic') ? 'basic' : i.packs[0]);

	/** the shorthand for an icon, to name it in chat: `bx-` and the name in kebab case (`bx-book-open` is BookOpen) */
	const nickname = (/** @type {string} */ name) => `bx-${name.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase()}`;

	async function copy(/** @type {string} */ name) {
		try {
			await navigator.clipboard.writeText(nickname(name));
			copied = name;
			setTimeout(() => (copied === name ? (copied = '') : null), 1500);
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
	<p class="mb-2 text-xs text-grey3" role="status">{query.trim() || style ? `${found.length} of ${icons.length}` : icons.length} icons. Click one to copy its shorthand (bx-, then its name).</p>
	<ul class="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2">
		{#each shown as i (i.name)}
			{@const Icon = components[i.name]}
			<li>
				<button type="button" onclick={() => copy(i.name)} use:tip={`${i.name} (${i.packs.join(', ')})`} data-tip-place="below" class="flex h-full w-full flex-col items-center gap-1.5 rounded-md border border-taupe3 px-1 py-2 text-dark hover:bg-taupe2">
					<span class="flex h-16 items-center justify-center">{#if Icon}<Icon pack={packOf(i)} width={size} height={size} aria-hidden="true" />{/if}</span>
					<span class="w-full truncate text-center text-xs {copied === i.name ? 'font-semibold' : 'text-grey3'}">{copied === i.name ? 'Copied' : nickname(i.name)}</span>
				</button>
			</li>
		{/each}
	</ul>
	<Pager total={found.length} size={PAGE} bind:page resetKey={query + style} />
	{#if !found.length}<p class="px-1 py-3 text-sm text-grey3">We are sorry: no icons match.</p>{/if}
{/if}
