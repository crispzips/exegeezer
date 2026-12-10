<script>
	import { newSection } from '#lib/utilities/typedSections.js';
	import { TYPE_KINDS, typesOf, typeOf } from '#lib/utilities/sectionTypes.js';

	/**
	 * The form for making a new section: its type, its title (the text of its header), its essence and its tags; under
	 * "Advanced settings", closed to begin with, its index values. Open it by setting `request` to what the section is
	 * made from (what `onsubmit` is given back, with the details added).
	 *
	 * Choosing a type for front or back matter fills in the title with the type's name (it can still be changed); a text
	 * type leaves the title alone.
	 *
	 * @type {{
	 *   request: { where?: 'front' | 'back' | 'text', parentId?: string | null, ids?: string[], sectionIds?: string[] } | null,
	 *   paragraphs: { id: string, text: string, level?: number, originalIndex?: number, frontmatter?: boolean, backmatter?: boolean, sectionType?: string }[],
	 *   onsubmit: (make: any) => void
	 * }}
	 */
	let { request = $bindable(null), paragraphs, onsubmit } = $props();

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	let type = $state('');
	let title = $state('');
	let essence = $state('');
	/** @type {string[]} */
	let tags = $state([]);
	let typedTag = $state('');
	/** the title as the last chosen type filled it in (so a title typed since is never overwritten) */
	let filled = '';

	// the section as it would be made now: its index values, and whether it falls inside front or back matter (which takes matter types)
	const made = $derived(request ? newSection(paragraphs, request) : null);
	const index = $derived(made ? made.list.findIndex((p) => p.id === made.id) : -1);
	const level = $derived(made && index >= 0 ? (made.list[index].level ?? 1) : 0);
	const inMatter = $derived.by(() => {
		if (!made) return false;
		const l = made.list;
		const i = l.findIndex((p) => p.id === made.id);
		let lv = level;
		if (l[i]?.frontmatter || l[i]?.backmatter) return true;
		for (let j = i - 1; j >= 0 && lv > 1; j--) {
			const x = l[j].level ?? 0;
			if (x > 0 && x < lv) {
				if (l[j].frontmatter || l[j].backmatter) return true;
				lv = x;
			}
		}
		return false;
	});

	$effect(() => {
		if (!request || !dialogEl || dialogEl.open) return;
		type = '';
		title = '';
		essence = '';
		tags = [];
		typedTag = '';
		filled = '';
		dialogEl.showModal();
	});

	/** @param {string} slug */
	function chooseType(slug) {
		type = slug;
		const t = typeOf(slug);
		// a matter type names the section; the title can then be changed, and a title typed by hand is left alone
		if (t?.paratext && (!title.trim() || title === filled)) {
			title = t.label;
			filled = t.label;
		} else if (!t?.paratext && title === filled) {
			title = '';
			filled = '';
		}
	}

	function addTag() {
		const name = typedTag.replace(/\s+/g, ' ').trim();
		if (name && !tags.some((t) => t.toLowerCase() === name.toLowerCase())) tags = [...tags, name];
		typedTag = '';
	}

	function submit() {
		if (!request) return;
		if (typedTag.trim()) addTag();
		onsubmit({ ...request, details: { title, type: type || null, essence, tags: [...tags] } });
		dialogEl?.close();
	}
</script>

<dialog
	bind:this={dialogEl}
	onclick={(e) => { if (e.target === dialogEl) dialogEl?.close(); }}
	onclose={() => (request = null)}
	class="m-auto w-[min(92vw,28rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40"
>
	{#if request}
		<form
			class="flex flex-col gap-3 text-sm"
			onsubmit={(e) => {
				e.preventDefault();
				submit();
			}}
		>
			<h2 class="text-base font-semibold">New section</h2>
			<label class="flex flex-col gap-1">
				<span class="text-grey3">Type</span>
				<select value={type} onchange={(e) => chooseType(e.currentTarget.value)} class="px-2 py-1">
					<option value="">No type</option>
					{#each TYPE_KINDS as k (k.label)}
						{#if !k.paratext || inMatter}
							<optgroup label={k.label}>
								{#each typesOf(k.paratext) as t (t.slug)}<option value={t.slug}>{t.label}</option>{/each}
							</optgroup>
						{/if}
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1">
				<span class="text-grey3">Title</span>
				<input type="text" bind:value={title} placeholder="New section" class="rounded-md px-2 py-1" />
			</label>
			<label class="flex flex-col gap-1">
				<span class="text-grey3">Essence</span>
				<textarea bind:value={essence} rows="3" class="rounded-md px-2 py-1"></textarea>
			</label>
			<div class="flex flex-col gap-1">
				<span class="text-grey3">Tags</span>
				<div class="flex flex-wrap gap-1">
					{#each tags as t (t)}
						<span class="inline-flex items-center gap-1 rounded-full bg-taupe2 px-2 py-0.5 text-xs">
							{t}
							<button type="button" aria-label="Remove tag {t}" onclick={() => (tags = tags.filter((x) => x !== t))} class="leading-none hover:text-red">×</button>
						</span>
					{/each}
				</div>
				<input
					type="text"
					bind:value={typedTag}
					placeholder="Add a tag, then press Enter"
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							addTag();
						}
					}}
					class="rounded-md px-2 py-1"
				/>
			</div>
			<details class="rounded-md border border-taupe2 p-2">
				<summary class="cursor-pointer font-medium">Advanced settings</summary>
				<dl class="mt-2 grid grid-cols-[8rem_minmax(0,1fr)] gap-x-2 gap-y-1">
					<dt class="text-grey3">Index</dt><dd>{index}</dd>
					<dt class="text-grey3">Heading level</dt><dd>{level}</dd>
				</dl>
			</details>
			<div class="mt-1 flex justify-end gap-2">
				<button type="button" onclick={() => dialogEl?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Cancel</button>
				<button type="submit" class="rounded-md bg-accent px-3 py-1.5 text-on-accent hover:bg-accent/75">Create section</button>
			</div>
		</form>
	{/if}
</dialog>
