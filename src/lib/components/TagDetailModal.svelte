<script>
	import { Scroll, MessageCircleReply, Feather, ChessPawn } from '@boxicons/svelte';
	import TagCredits from '#lib/components/TagCredits.svelte';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';

	/**
	 * Everything about one of the user's tags: its properties, what each global set it is in says of it, and the texts,
	 * commentaries and personae the user has put it on. Opened with `open(tagId)`. A local tag that nobody else has
	 * used can be renamed here (click its name); given the name of another tag, the user is asked whether to put that
	 * one in its place. `onrename` is run after either.
	 *
	 * With `everyone` (the admin page; `'public'` for the search page, which leaves out private texts), it is any tag in use, with everyone's uses of it, and nothing to change; a text
	 * marked as not `open` to the viewer is named but not linked.
	 *
	 * @type {{ onrename?: () => void, everyone?: boolean | 'public' }}
	 */
	let { onrename, everyone = false } = $props();

	/** @type {Awaited<ReturnType<typeof import('#lib/server/tags.js').usedTag>>} */
	let tag = $state(null);
	let message = $state('');
	/** the tag last asked for, so a slow answer for an earlier one is dropped */
	let asked = '';
	/** @type {HTMLDialogElement | undefined} */
	let dialog = $state();
	/** whether the name is open for editing, and what is typed there */
	let editing = $state(false);
	let draft = $state('');
	/** why the last rename wasn't made */
	let refusal = $state('');
	/** the question open about using an existing tag */
	let question = $state(
		/** @type {{ title: string, message: string, confirm: string, run: () => void } | null} */ (
			null
		)
	);

	export async function open(/** @type {string} */ id) {
		asked = id;
		tag = null;
		message = '';
		refusal = '';
		editing = false;
		question = null;
		dialog?.showModal();
		try {
			const res = await fetch(`/api/${everyone === 'public' ? 'tags/public' : everyone ? 'admin/tags' : 'tags/used'}/${id}`);
			if (!res.ok) throw new Error(`${res.status}`);
			const found = await res.json();
			if (asked === id) tag = found;
		} catch {
			if (asked === id) message = 'Could not load the tag.';
		}
	}

	function startEdit() {
		draft = tag?.name ?? '';
		refusal = '';
		editing = true;
	}

	/** leave the name: save it if it changed, otherwise just close it */
	function commit() {
		if (!editing || !tag) return; // already left (e.g. Enter, then the blur from the field going away)
		editing = false;
		const next = draft.trim();
		if (next && next !== tag.name) rename(tag, next);
	}

	/**
	 * Gives a tag a new name, or (with `existing`) puts that tag in its place.
	 * @param {NonNullable<typeof tag>} from
	 * @param {string} name
	 * @param {string} [existing]
	 */
	async function rename(from, name, existing) {
		const { id } = from;
		try {
			const res = await fetch(`/api/tags/used/${id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name, existing })
			});
			const answer = await res.json().catch(() => null);
			if (res.ok) {
				if (asked === id) {
					asked = answer.id;
					tag = answer;
				}
				onrename?.();
			} else if (asked !== id) return;
			else if (answer?.existing) askToUse(from, answer.existing);
			else refusal = answer?.message ?? 'Could not rename the tag.';
		} catch {
			if (asked === id) refusal = 'Could not rename the tag.';
		}
	}

	/** `3 texts, 1 commentary and 2 personae`: what a tag is on */
	function linked(/** @type {NonNullable<typeof tag>} */ on) {
		const parts = [
			[on.texts.length, 'text', 'texts'],
			[on.commentaries.length, 'commentary', 'commentaries'],
			[on.personae.length, 'persona', 'personae'],
			[on.characters.length, 'character', 'characters']
		]
			.filter(([n]) => n)
			.map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
		return new Intl.ListFormat('en-GB').format(parts);
	}

	/**
	 * @param {NonNullable<typeof tag>} from
	 * @param {{ id: string, name: string, sets: string[] }} existing
	 */
	function askToUse(from, existing) {
		const kind = existing.sets.length ? `a global tag in ${existing.sets.join(', ')}` : 'a tag';
		question = {
			title: 'Use the existing tag?',
			message: `There is already ${kind} named “${existing.name}”. Assign it to the ${linked(from)} tagged “${from.name}”?\n\n“${from.name}” will be deleted. This cannot be undone.`,
			confirm: 'Assign tag',
			run: () => rename(from, existing.name, existing.id)
		};
	}

	const day = (/** @type {string} */ iso) =>
		new Date(iso).toLocaleDateString(undefined, { dateStyle: 'long' });
	const link = (/** @type {unknown} */ value) =>
		typeof value === 'string' && /^https?:\/\/\S+$/i.test(value);
	const empty = (/** @type {unknown} */ value) =>
		value === null || value === '' || (Array.isArray(value) && !value.length);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- source links leave the app for an outside site -->

<!-- one property: its name, then its value -->
{#snippet property(/** @type {string} */ name, /** @type {unknown} */ value)}
	<div class="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-2">
		<dt class="break-words text-grey3">{name}</dt>
		<dd class="min-w-0 break-words text-dark">{@render shown(value)}</dd>
	</div>
{/snippet}

<!-- a value of any shape, as a source's own records have lists and records within them -->
{#snippet shown(/** @type {unknown} */ value)}
	{#if empty(value)}
		<span class="text-grey3">None</span>
	{:else if Array.isArray(value)}
		<ul class="flex flex-col gap-2">
			{#each value as item, i (i)}<li>{@render shown(item)}</li>{/each}
		</ul>
	{:else if typeof value === 'object'}
		<dl class="flex flex-col gap-0.5 border-l-2 border-taupe3 pl-2 text-xs">
			{#each Object.entries(value ?? {}) as [name, inner] (name)}
				{#if !empty(inner)}
					<div>
						<dt class="inline text-grey3">{name}:</dt>
						<dd class="inline">{@render shown(inner)}</dd>
					</div>
				{/if}
			{/each}
		</dl>
	{:else if link(value)}
		<a href={String(value)} target="_blank" rel="noopener noreferrer" class="break-all underline"
			>{value}</a
		>
	{:else}
		<span class="whitespace-pre-line">{value}</span>
	{/if}
{/snippet}

<!-- the tagged texts, or commentaries; one the user may no longer read is only counted -->
{#snippet textList(
	/** @type {string} */ heading,
	/** @type {string} */ one,
	/** @type {typeof Scroll} */ Icon,
	/** @type {NonNullable<typeof tag>['texts']} */ list
)}
	<h3 class="mb-1 font-semibold not-first:mt-4">{heading} ({list.length})</h3>
	{#if list.length}
		<ul class="divide-y divide-taupe3">
			{#each list as t, i (t?.id ?? i)}
				<li>
					{#if t && /** @type {{ open?: boolean }} */ (t).open === false}
						<span class="flex items-center gap-2 px-2 py-1.5">
							<Icon width={18} height={18} class="shrink-0" />
							<span class="min-w-0 flex-1 break-words">{t.title}</span>
							<span class="shrink-0 text-xs text-grey3">{t.productionStatus} · {t.visibility}</span>
						</span>
					{:else if t}
						<a
							href="/exejeeze?text={t.id}"
							class="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-taupe2"
						>
							<Icon width={18} height={18} class="shrink-0" />
							<span class="min-w-0 flex-1 break-words">{t.title}</span>
							<span class="shrink-0 text-xs text-grey3">{t.productionStatus} · {t.visibility}</span>
						</a>
					{:else}
						<span class="block px-2 py-1.5 text-grey3">A private {one}</span>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-xs text-grey3">{everyone ? `This tag is on no ${one}.` : `You have not put this tag on any ${one}.`}</p>
	{/if}
{/snippet}

<dialog
	bind:this={dialog}
	onclick={(e) => {
		if (e.target === dialog) dialog?.close();
	}}
	onclose={() => {
		asked = '';
		editing = false;
	}}
	aria-label={tag ? `Tag: ${tag.name}` : 'Tag'}
	class="m-auto max-h-[85vh] w-[min(92vw,56rem)] overflow-y-auto rounded-lg border border-taupe2 bg-taupe1 text-dark backdrop:bg-black/40"
>
	<!-- (padded inside, so a click on the padding isn't taken for one outside) -->
	<div class="flex flex-col gap-4 p-5 text-sm">
		{#if tag}
			<div class="flex flex-col gap-1">
				<!-- the name: a heading, which becomes an input on click where the tag may be renamed -->
				{#if editing}
					<!-- svelte-ignore a11y_autofocus -->
					<input
						autofocus
						bind:value={draft}
						maxlength="200"
						aria-label="Tag name"
						onkeydown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								commit();
							} else if (e.key === 'Escape') {
								e.preventDefault();
								e.stopPropagation();
								editing = false;
							}
						}}
						onblur={commit}
						class="-mx-2 w-[calc(100%+1rem)] rounded-md px-2 py-1 text-lg font-semibold"
					/>
				{:else if tag.editable}
					<h2 class="text-lg font-semibold">
						<button
							type="button"
							onclick={startEdit}
							class="-mx-2 w-[calc(100%+1rem)] cursor-text rounded-md px-2 py-1 text-left break-words hover:bg-taupe2"
							>{tag.name}</button
						>
					</h2>
				{:else}
					<h2 class="py-1 text-lg font-semibold break-words">{tag.name}</h2>
				{/if}
				{#if refusal}<p role="alert" class="text-red">{refusal}</p>{/if}
				{#if tag.editable}
					<p class="text-xs text-grey3">
						Click the name to change it. It saves when you leave the field; Esc cancels.
					</p>
				{/if}
			</div>
			<div class="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<div class="flex min-w-0 flex-col gap-4">
					<dl class="flex flex-col gap-1">
						{@render property('Scope', tag.sets.length ? 'Global' : 'Local')}
						{@render property(
							tag.sets.length > 1 ? 'Sets' : 'Set',
							tag.sets.map((s) => s.name).join(', ')
						)}
						{@render property('Imported', tag.imported ? 'Yes' : 'No')}
						{@render property('Created', day(tag.createdAt))}
						{@render property(everyone ? 'First used' : 'You first used it', day(tag.firstUsed))}
						{@render property('Tag ID', tag.id)}
					</dl>
					{#each tag.sets as set (set.id)}
						<section class="border-t border-taupe3 pt-3">
							<h3 class="mb-2 font-semibold">In {set.name}</h3>
							<dl class="flex flex-col gap-1">
								{@render property('Code', set.code)}
								{@render property('Broader tag', set.broader)}
								{@render property('Notes', set.notes)}
								{@render property('About the set', set.description)}
								{@render property('Set version', set.version)}
								{@render property('Set source', set.sourceUrl)}
								{@render property('Licence', set.licenseUrl)}
							</dl>
							{#if set.records?.length}
								<h4 class="mt-3 mb-1 text-grey3">
									{set.records.length === 1 ? 'Source record' : 'Source records'}
								</h4>
								<ul class="flex flex-col gap-3">
									{#each set.records as record, i (i)}
										<li>
											<dl class="flex flex-col gap-1">
												{#each Object.entries(record) as [name, value] (name)}
													{@render property(name, value)}
												{/each}
											</dl>
										</li>
									{/each}
								</ul>
							{/if}
							<div class="mt-2"><TagCredits credits={[set]} /></div>
						</section>
					{/each}
				</div>
				<div class="min-w-0">
					{@render textList('Texts', 'text', Scroll, tag.texts)}
					{@render textList('Commentaries', 'commentary', MessageCircleReply, tag.commentaries)}
					<h3 class="mt-4 mb-1 font-semibold">Personae ({tag.personae.length})</h3>
					{#if tag.personae.length}
						<ul class="divide-y divide-taupe3">
							{#each tag.personae as pa (pa.id)}
								<li>
									<a
										href="/persona/{pa.id}"
										class="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-taupe2"
									>
										<Feather width={18} height={18} class="shrink-0" />
										<span class="min-w-0 flex-1 break-words">{pa.name}</span>
									</a>
								</li>
							{/each}
						</ul>
					{:else}
						<p class="text-xs text-grey3">{everyone ? 'This tag is on no persona.' : 'You have not put this tag on any persona.'}</p>
					{/if}
					{#if tag.characters.length}
						<h3 class="mt-4 mb-1 font-semibold">Characters ({tag.characters.length})</h3>
						<ul class="divide-y divide-taupe3">
							{#each tag.characters as c (c.id)}
								<li class="flex items-center gap-2 px-2 py-1.5">
									<ChessPawn width={18} height={18} class="shrink-0" />
									<span class="min-w-0 flex-1 break-words">{c.name}</span>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			</div>
		{:else if message}
			<p role="alert" class="text-red">{message}</p>
		{:else}
			<p role="status" class="text-grey3">Loading…</p>
		{/if}
		<div class="flex justify-end">
			<button
				type="button"
				onclick={() => dialog?.close()}
				class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button
			>
		</div>
	</div>
</dialog>

<ConfirmDialog bind:request={question} />
