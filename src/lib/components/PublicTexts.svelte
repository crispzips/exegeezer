<script>
	import { goto } from '$app/navigation';
	import { Scroll, MessageCircleReply, MessageBubblePlus, MessageBubbleEdit, GitBranch } from '@boxicons/svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { shareAlike, detailsOf } from '#lib/shareAlike.svelte.js';

	/**
	 * The public texts listed on a persona's or user's page, palimpsests included. Texts that say what the viewer
	 * `can` do with them get buttons at the end of their row, shown on hover or keyboard focus: write a new commentary
	 * on the text, or fork it (either opens the result in the Monocle) and, where the viewer has commentaries on the
	 * text (`mine`), go to those on their profile. Another toggles their mark that they have read it: a
	 * fleuron, plain until then and, once read, larger, glowing, in the accent colour and showing without hover.
	 *
	 * @type {{ texts: { id: string, title: string, status: string, commentary: boolean, can?: { comment: boolean, fork: boolean, mine: boolean, markedRead: boolean } }[] }}
	 */
	let { texts } = $props();

	/** what a row shows only while it is hovered, or holds the keyboard's focus */
	const onHover = 'opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100';

	let busy = $state(false);
	let problem = $state('');
	/** read marks changed here since the page was loaded @type {Record<string, boolean>} */
	let marked = $state({});
	/** @type {Record<string, boolean>} */
	let marking = $state({});

	/** @param {string} id @param {boolean} on */
	async function mark(id, on) {
		marked[id] = on; // shown at once, and taken back if it can't be saved
		marking[id] = true;
		problem = '';
		try {
			const res = await fetch(`/api/texts/${id}/read`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ read: on }) });
			if (!res.ok) throw new Error(`${res.status}`);
		} catch (err) {
			console.warn('Could not save the read mark', err);
			marked[id] = !on;
			problem = 'Could not mark it.';
		} finally {
			marking[id] = false;
		}
	}

	/** @param {string} id @param {'commentary' | 'fork'} route @param {string} failure */
	async function act(id, route, failure) {
		if (busy) return;
		busy = true;
		problem = '';
		// a fork carries the text's licence (see licenses.js)
		if (route === 'fork' && !(await shareAlike.agree([], await detailsOf(id)))) return void (busy = false);
		try {
			const res = await fetch(`/api/texts/${id}/${route}`, { method: 'POST' });
			const body = await res.json().catch(() => null);
			if (!res.ok) problem = body?.message ?? failure;
			else await goto(`/exejeeze?text=${body.id}`);
		} catch (err) {
			console.warn(failure, err);
			problem = failure;
		} finally {
			busy = false;
		}
	}
</script>

{#snippet action(/** @type {any} */ Icon, /** @type {boolean} */ allowed, /** @type {string} */ words, /** @type {string} */ refusal, /** @type {string} */ label, /** @type {() => void} */ run)}
	<!-- (aria-disabled, not disabled: a disabled button would show no tooltip to say why) -->
	<button type="button" onclick={() => allowed && run()} aria-disabled={!allowed || busy} aria-label={allowed ? label : `${label}: ${refusal}`} use:tip={allowed ? words : refusal} data-tip-place="below" class="rounded-md p-1 {allowed ? 'hover:bg-taupe3' : 'cursor-default opacity-40'}">
		<Icon width={18} height={18} />
	</button>
{/snippet}

<section aria-label="Public texts">
	<h2 class="mb-2 text-sm font-medium text-dark">Public texts</h2>
	{#if problem}<p role="alert" class="mb-2 text-sm text-red">{problem}</p>{/if}
	{#if texts.length}
		<ul class="divide-y divide-taupe3 text-sm">
			{#each texts as t (t.id)}
				{@const Icon = t.commentary ? MessageCircleReply : Scroll}
				<li class="group flex items-center rounded-md hover:bg-taupe2">
					<a href="/exejeeze?text={t.id}" class="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5">
						<Icon width={18} height={18} class="shrink-0" />
						<span class="min-w-0 flex-1 truncate text-dark">{t.title}</span>
						<span class="shrink-0 text-xs text-grey3">{t.status}</span>
					</a>
					{#if t.can}
						{@const isRead = marked[t.id] ?? t.can.markedRead}
						<!-- (the toggle comes last, so that those left showing stand in a column) -->
						<span class="flex w-32 shrink-0 items-center justify-end gap-0.5 pr-1">
							<span class="flex gap-0.5 {onHover}">
								{@render action(MessageBubblePlus, t.can.comment, 'Write a commentary', "You can't comment on this", `Write a commentary on ${t.title}`, () => act(t.id, 'commentary', 'Could not open a commentary.'))}
								{@render action(GitBranch, t.can.fork, 'Fork', "You can't fork this", `Fork ${t.title}`, () => act(t.id, 'fork', 'Could not fork it.'))}
							</span>
							{#if t.can.mine}
								<a href="/profile?tab=commentaries&on={t.id}" aria-label="Your commentaries on {t.title}" use:tip={'Your commentaries on this'} data-tip-place="below" class="rounded-md p-1 hover:bg-taupe3 {onHover}"><MessageBubbleEdit width={18} height={18} /></a>
							{/if}
							<label use:tip={'Mark as read'} data-tip-place="below" class="relative flex size-6.5 cursor-pointer items-center justify-center rounded-md hover:bg-taupe3 has-focus-visible:outline-2 has-focus-visible:outline-accent {isRead ? '' : onHover}">
								<!-- (the checkbox is for the keyboard and screen readers: what shows is the fleuron) -->
								<input type="checkbox" checked={isRead} disabled={marking[t.id]} onchange={(e) => mark(t.id, e.currentTarget.checked)} aria-label="Mark {t.title} as read" class="sr-only" />
								<span aria-hidden="true" class="leading-none select-none {isRead ? 'fleuron text-2xl text-accent' : 'text-lg text-dark'}">&#x2767;</span>
							</label>
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-sm text-grey3">None yet.</p>
	{/if}
</section>

<style>
	/* the mark of a text that has been read glows in the theme's accent */
	.fleuron {
		text-shadow:
			0 0 6px color-mix(in srgb, var(--color-accent) 65%, transparent),
			0 0 12px color-mix(in srgb, var(--color-accent) 40%, transparent);
	}
</style>
