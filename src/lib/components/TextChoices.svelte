<script>
	import CraftIcon from '#lib/components/icons/CraftIcon.svelte';
	import { joinNames } from '#lib/textStatus.js';

	/**
	 * A search of the texts in Exegeezer the user may read, by title, and the list of what it finds: for making a text
	 * bubble, or (with `linear`) for taking a paragraph from. `onchoose` is given the chosen text's id.
	 *
	 * @type {{ textId: string | null, linear?: boolean, onchoose: (id: string) => void }}
	 */
	let { textId, linear = false, onchoose } = $props();

	let query = $state('');
	/** @type {{ id: string, title: string, type: string, tessellation: string | null, publishedAt: string | null, authors: string[] }[] | null} */
	let found = $state(null);
	let message = $state('');

	// search as the title is typed: after a short pause, dropping any answer to an earlier spelling
	$effect(() => {
		const url = `/api/bubbles?${new URLSearchParams({ for: textId ?? '', q: query, ...(linear ? { linear: '1' } : {}) })}`;
		const stop = new AbortController();
		const timer = setTimeout(
			async () => {
				message = '';
				try {
					const res = await fetch(url, { signal: stop.signal });
					if (!res.ok) throw new Error(`${res.status}`);
					found = await res.json();
				} catch (err) {
					if (!stop.signal.aborted) {
						console.warn('Could not search the texts', err);
						found = [];
						message = 'Could not search the texts.';
					}
				}
			},
			query ? 150 : 0
		);
		return () => {
			clearTimeout(timer);
			stop.abort();
		};
	});

	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
</script>

<!-- svelte-ignore a11y_autofocus -->
<input type="search" autofocus bind:value={query} maxlength="200" aria-label="Search by title" placeholder="Search by title…" class="mt-3 w-full shrink-0 rounded-md px-2 py-1 text-sm" />
<div class="mt-2 min-h-0 flex-1 overflow-y-auto">
	{#if found === null}
		<p class="text-sm text-grey3">Loading…</p>
	{:else if found.length}
		<ul class="flex flex-col">
			{#each found as t (t.id)}
				<li>
					<button type="button" onclick={() => onchoose(t.id)} class="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-taupe2">
						<span class="mt-0.5 shrink-0"><CraftIcon craft={t.tessellation ? 'beading' : 'stringing'} width={16} height={16} /></span>
						<span class="min-w-0">
							<span class="block text-sm font-medium break-words">{t.title}</span>
							<span class="block text-xs break-words text-grey3">{[t.authors.length ? joinNames(t.authors) : '', t.publishedAt ? day(t.publishedAt) : ''].filter(Boolean).join(' · ')}</span>
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-sm text-grey3">{message || 'No texts found.'}</p>
	{/if}
</div>
