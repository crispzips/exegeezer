<script module>
	/** what else a heading is told: `name` where its words are only a sign, and the `Icon` to show for them
	 * @typedef {{ name?: string, Icon?: typeof import('@boxicons/svelte').Scroll }} HeadingExtras */
</script>

<script>
	import { Scroll, MessageCircleReply, BookLibrary, TextUnderline, Hashtag, Feather, WorkflowAlt, History, Eye, EyeAlt, EyeClosed } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import TagBubbles from '#lib/components/TagBubbles.svelte';
	import StatusIcon from '#lib/components/icons/StatusIcon.svelte';
	import Datum from '#lib/components/Datum.svelte';

	/**
	 * A user's texts as a list (title, author, status, visibility, created) or as icons. Headings are icons, with the
	 * words as their tooltips, and so are each text's status and visibility.
	 * Shared by the profile's Texts and Commentaries tabs and the import modal's "From Your Texts".
	 * Texts that say whether they are `commented` get a column after the title, headed with a diple (⸖), marking those
	 * with a commentary.
	 * Texts that come with `tags` get a column showing them in the list.
	 * With `glosses`, the texts are commentaries: each row names what it glosses (its `referent`, with the icon for its
	 * kind). Its number of `comments` is told in the icon view. A commentary with a commentary of its own is marked too.
	 * `view` is 'list' or 'icons' (where a label shows the whole title while its icon is hovered or focused).
	 * `onselect(text)` runs when a row is clicked, and
	 * `oniconselect(text)` (default: `onselect`) when an icon is. `actions` (optional) draws
	 * extra buttons at the end of each list row, shown on hover or keyboard focus.
	 * With `onfilter(key, value)`, the data in a row's cells (its tags, authors, status, visibility, date, and the mark that it is
	 * commented on) narrow the list when clicked, `key` being the filter's key. `heading` (optional) draws each column's heading in place of this list's, being told the column's key, its words and
	 * its `HeadingExtras`.
	 *
	 * @type {{
	 *   texts: { id: string, title: string, type: string, author?: string | null, productionStatus: string, visibility: string, createdAt: string, commented?: boolean, authors?: string[], tags?: { id: string, name: string }[], referent?: { kind: 'text' | 'commentary' | 'anthology', title: string | null }, comments?: number }[],
	 *   view?: 'list' | 'icons',
	 *   onfilter?: (key: string, value: string) => void,
	 *   glosses?: boolean,
	 *   onselect?: (t: any) => void,
	 *   oniconselect?: (t: any) => void,
	 *   actions?: import('svelte').Snippet<[any]>,
	 *   heading?: import('svelte').Snippet<[string, string, HeadingExtras]>
	 * }}
	 */
	let { texts, view = 'list', glosses = false, onselect, oniconselect, actions, heading, onfilter } = $props();

	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
	/** @type {Record<string, string>} */
	const typeLabel = { original: 'Original text', commentary: 'Commentary' };
	// what a commentary can gloss (there are no anthologies yet)
	const referentKinds = {
		text: { Icon: Scroll, label: 'text' },
		commentary: { Icon: MessageCircleReply, label: 'commentary' },
		anthology: { Icon: BookLibrary, label: 'anthology' }
	};
	const named = (/** @type {string | null} */ title) => title ?? 'A private text';
	const count = (/** @type {number} */ n) => `${n} ${n === 1 ? 'comment' : 'comments'}`;

	let marks = $derived(glosses || texts.some((t) => t.commented !== undefined));
	let tagged = $derived(texts.some((t) => t.tags !== undefined));
	// (the title and the tags share the width the other columns leave)
	let cols = $derived(
		[
			// the icon columns widen when the menu symbolism writes their icons as words (app.css)
			'var(--tb-type, 1.25rem)',
			'minmax(0,1fr)',
			...(marks ? ['var(--tb-marks, 2.25rem)'] : []),
			...(tagged ? ['minmax(0,1fr)'] : []),
			...(marks ? ['5.5rem', '5rem'] : ['6.5rem', '5.5rem']),
			'var(--tb-visibility, 4rem)',
			'5rem',
			...(actions ? ['var(--tb-actions, 3.5rem)'] : [])
		].join(' ')
	);
</script>

<!-- a column's heading: its icon or words, unless the list's user draws it -->
{#snippet column(/** @type {string} */ key, /** @type {string} */ words, /** @type {HeadingExtras} */ extras = {})}
	{#if heading}
		{@render heading(key, words, extras)}
	{:else if extras.Icon}
		<span class="inline-block align-middle" role="img" aria-label={words} use:tip={words} data-tip-place="below"><extras.Icon size="sm" class="text-inherit!" aria-hidden="true" /></span>
	{:else}
		{words}
	{/if}
{/snippet}

{#if view === 'list'}
	<!-- with a column of tags the list keeps a width its columns fit in, and a narrow window scrolls it sideways -->
	<!-- (so does any list whose icons the menu symbolism writes as words: tb-scroll, app.css) -->
	<div class={tagged ? 'overflow-x-auto' : 'tb-scroll'}>
	<div class={tagged ? 'min-w-(--tb-min-tagged,46rem)' : 'min-w-(--tb-min,0)'}>
	<div style:grid-template-columns={cols} data-menu="row" class="grid items-center gap-x-2 [--label-size:var(--text-xs)] border-b border-taupe3 px-1 pb-1 text-xs text-grey3">
		<span></span><span>{@render column('title', glosses ? 'Title and what it glosses' : 'Title', { Icon: TextUnderline })}</span>{#if marks}<span class="text-center text-xl leading-4" use:tip={'Commented on'}>{#if heading}{@render heading('commented', '⸖', { name: 'Commented on' })}{:else}<span aria-hidden="true">⸖</span><span class="sr-only">Commented on</span>{/if}</span>{/if}{#if tagged}<span>{@render column('tags', 'Tags', { Icon: Hashtag })}</span>{/if}<span>{@render column('author', 'Author', { Icon: Feather })}</span><span>{@render column('status', 'Status', { Icon: WorkflowAlt })}</span><span>{@render column('visibility', 'Visibility', { Icon: EyeAlt })}</span><span class="text-right">{@render column('created', 'Created', { Icon: History })}</span>{#if actions}<span></span>{/if}
	</div>
	<ul class="divide-y divide-taupe3 text-sm">
		{#each texts as t (t.id)}
			{@const Icon = t.type === 'commentary' ? MessageCircleReply : Scroll}
			{@const Seen = t.visibility === 'public' ? Eye : EyeClosed}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
			<li onclick={() => onselect?.(t)} style:grid-template-columns={cols} class="group grid cursor-pointer items-center gap-x-2 rounded-md px-1 hover:bg-taupe2 {tagged ? 'min-h-12' : ''}">
				<span class="inline-flex" role="img" aria-label={typeLabel[t.type] ?? t.type} use:tip={typeLabel[t.type] ?? t.type}><Icon size="sm" aria-hidden="true" /></span>
				<!-- the title selects the text (the whole row does too, for the mouse) -->
				<button type="button" onclick={(e) => { e.stopPropagation(); onselect?.(t); }} class="min-w-0 py-2 text-left">
					<span class="block truncate font-medium text-dark">{t.title}</span>
					{#if glosses && t.referent}
						{@const kind = referentKinds[t.referent.kind]}
						<span class="flex min-w-0 items-center gap-1 text-xs text-grey3" use:tip={`On the ${kind.label}: ${named(t.referent.title)}`}>
							<kind.Icon width={14} height={14} class="shrink-0" aria-label="On the {kind.label}" />
							<span class="truncate">{named(t.referent.title)}</span>
						</span>
					{/if}
				</button>
				{#if marks}
					{#if t.commented}
						<Datum onfilter={onfilter && (() => onfilter('commented', 'Yes'))} label="has a commentary" class="justify-self-center"><span class="inline-flex items-center justify-center text-taupe5" role="img" aria-label="Has a commentary" use:tip={'Has a commentary'}><MessageCircleReply size="sm" /></span></Datum>
					{:else}
						<span></span>
					{/if}
				{/if}
				{#if tagged}
					<span class="min-w-0"><TagBubbles tags={t.tags ?? []} onpick={onfilter && ((id) => onfilter('tag', id))} /></span>
				{/if}
				<span class="flex min-w-0 flex-wrap gap-x-1 truncate text-xs text-dark" title={t.author ?? ''}>
					{#if onfilter && t.authors?.length}
						{#each t.authors as a, i (i)}<Datum onfilter={() => onfilter('author', a)} label="author {a}" class="truncate">{a}{i < t.authors.length - 1 ? ',' : ''}</Datum>{/each}
					{:else}{t.author ?? '—'}{/if}
				</span>
				<Datum onfilter={onfilter && (() => onfilter('status', t.productionStatus))} label="status {t.productionStatus}" class="justify-self-start"><StatusIcon status={t.productionStatus} class="justify-self-start text-grey3" /></Datum>
				<Datum onfilter={onfilter && (() => onfilter('visibility', t.visibility))} label="visibility {t.visibility}" class="justify-self-start"><span class="justify-self-start text-grey3" role="img" aria-label={t.visibility} use:tip={t.visibility === 'public' ? 'Public' : 'Private'} data-tip-place="below"><Seen size="sm" class="text-inherit!" aria-hidden="true" /></span></Datum>
				<Datum onfilter={onfilter && (() => onfilter('created', t.createdAt))} label="created {day(t.createdAt)}" class="justify-self-end text-right"><span class="text-right text-xs text-grey3">{day(t.createdAt)}</span></Datum>
				{#if actions}
					<span class="flex justify-end gap-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">{@render actions(t)}</span>
				{/if}
			</li>
		{/each}
	</ul>
	</div>
	</div>
{:else}
	<ul class="flex flex-wrap gap-5">
		{#each texts as t (t.id)}
			{@const Icon = t.type === 'commentary' ? MessageCircleReply : Scroll}
			{@const about = glosses && t.referent ? `${t.title}, on the ${referentKinds[t.referent.kind].label} “${named(t.referent.title)}”: ${count(t.comments ?? 0)}` : `${t.title} (${typeLabel[t.type] ?? t.type})`}
			<li class="w-16">
				<button type="button" onclick={() => (oniconselect ?? onselect)?.(t)} aria-label={about} class="group flex w-full flex-col items-center gap-1.5">
					<span class="flex size-16 items-center justify-center rounded-bubble border-4 border-taupe3 bg-taupe2 shadow-sm group-hover:bg-taupe3">
						<Icon size="lg" />
					</span>
					<!-- on hover or focus the label grows to the whole title, over what is below and without moving it (nor
					     catching the pointer there) -->
					<span class="relative h-6.5 w-full">
						<span class="pointer-events-none absolute top-0 left-1/2 w-full -translate-x-1/2 truncate rounded-2xl border border-taupe3 bg-taupe1 px-2 py-1 text-center text-xs text-taupe5 shadow-lg group-hover:z-10 group-hover:w-max group-hover:max-w-32 group-hover:min-w-full group-hover:overflow-visible group-hover:break-words group-hover:whitespace-normal group-focus-visible:z-10 group-focus-visible:w-max group-focus-visible:max-w-32 group-focus-visible:min-w-full group-focus-visible:overflow-visible group-focus-visible:break-words group-focus-visible:whitespace-normal">{t.title}</span>
					</span>
				</button>
			</li>
		{/each}
	</ul>
{/if}
