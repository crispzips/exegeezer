<script>
	import { invalidateAll } from '$app/navigation';
	import { correspond } from '#lib/correspondence.js';

	/**
	 * What is waiting for agreement (the user's, or others' on something the user asked), requests to correspond in
	 * either direction, and the renunciations the user's personae have made.
	 *
	 * @type {{
	 *   requests: { id: string, textId: string | null, title: string | null, authors: string[], persona: string | null, what: string, mine: boolean, agreed: number, needed: number, awaitingMe: boolean }[],
	 *   correspondence: import('#lib/correspondence.js').Correspondence[],
	 *   renunciations: { textId: string, personaId: string, persona: string, title: string, visibility: string, extreme: boolean, createdAt: string }[]
	 * }}
	 */
	let { requests, correspondence, renunciations } = $props();

	let message = $state('');
	let busy = $state(false);
	const day = (/** @type {string} */ iso) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });

	/** @param {string} url @param {unknown} body */
	async function send(url, body) {
		if (busy) return;
		busy = true;
		message = '';
		try {
			const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
			const answer = await res.json().catch(() => null);
			if (!res.ok || answer?.message) message = answer?.message ?? 'Could not do that.';
			await invalidateAll();
		} catch {
			message = 'Could not do that.';
		} finally {
			busy = false;
		}
	}

	/** @param {string} userId @param {'accept' | 'end'} action */
	async function answerCorrespondence(userId, action) {
		if (busy) return;
		busy = true;
		message = await correspond(userId, action);
		await invalidateAll();
		busy = false;
	}

	/** @param {(typeof requests)[number]} r */
	function agree(r) {
		const forGood = r.what === 'Burn' || r.what === 'Delete' || r.what.includes('extreme prejudice');
		if (forGood && !confirm(`${r.what}: this can never be undone. Agree?`)) return;
		if (r.what.includes('“published”') && !confirm('Publishing is for good: a published, public text can never be deleted. Agree?')) return;
		send(`/api/proposals/${r.id}`, { agree: true });
	}
</script>

<div class="flex flex-col gap-3 text-sm">
	{#if message}<p role="status">{message}</p>{/if}
	<section aria-label="Waiting for agreement">
		<h2 class="mb-1 font-medium text-dark">Waiting for agreement</h2>
		{#if requests.length || correspondence.length}
			<ul class="divide-y divide-taupe3">
				{#each requests as r (r.id)}
					<li class="flex flex-wrap items-center gap-2 py-2">
						<div class="min-w-0 flex-1">
							<p class="text-dark">{r.what}{r.persona ? `, as ${r.persona}` : ''}</p>
							<p class="text-xs text-grey3">
								{#if r.textId}<a href="/exejeeze?text={r.textId}" class="underline">{r.title}</a>{r.authors.length ? ` by ${r.authors.join(', ')}` : ''} · {/if}{r.agreed} of {r.needed} agreed
							</p>
						</div>
						{#if r.awaitingMe}
							<button type="button" disabled={busy} onclick={() => agree(r)} class="rounded-md bg-accent px-3 py-1 font-medium text-on-accent hover:bg-accent/90 disabled:opacity-50">Agree</button>
							<button type="button" disabled={busy} onclick={() => send(`/api/proposals/${r.id}`, { agree: false })} class="rounded-md border border-taupe3 px-3 py-1 hover:bg-taupe2">Decline</button>
						{:else}
							<button type="button" disabled={busy} onclick={() => send(`/api/proposals/${r.id}`, { agree: false })} class="rounded-md border border-taupe3 px-3 py-1 hover:bg-taupe2">{r.mine ? 'Withdraw' : 'Decline'}</button>
						{/if}
					</li>
				{/each}
				{#each correspondence as c (c.userId)}
					{@const who = c.name || 'No name'}
					<li class="flex flex-wrap items-center gap-2 py-2">
						<p class="min-w-0 flex-1 text-dark">
							{#if c.state === 'received'}<a href="/user/{encodeURIComponent(c.userId)}" class="underline">{who}</a> asks to correspond with you{:else}You asked to correspond with <a href="/user/{encodeURIComponent(c.userId)}" class="underline">{who}</a>{/if}
							<span class="block text-xs text-grey3">If accepted, you each see the other's email address.</span>
						</p>
						{#if c.state === 'received'}
							<button type="button" disabled={busy} onclick={() => answerCorrespondence(c.userId, 'accept')} class="rounded-md bg-accent px-3 py-1 font-medium text-on-accent hover:bg-accent/90 disabled:opacity-50">Accept</button>
						{/if}
						<button type="button" disabled={busy} onclick={() => answerCorrespondence(c.userId, 'end')} class="rounded-md border border-taupe3 px-3 py-1 hover:bg-taupe2">{c.state === 'received' ? 'Decline' : 'Withdraw'}</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-grey3">Nothing is waiting.</p>
		{/if}
	</section>

	{#if renunciations.length}
		<hr class="border-taupe3" />
		<section aria-label="Renunciations">
			<h2 class="mb-1 font-medium text-dark">Renunciations</h2>
			<ul class="divide-y divide-taupe3">
				{#each renunciations as r (r.textId + r.personaId)}
					<li class="flex flex-wrap items-center gap-2 py-2">
						<div class="min-w-0 flex-1">
							<p>{#if r.visibility === 'public'}<a href="/exejeeze?text={r.textId}" class="text-dark underline">{r.title}</a>{:else}<span class="text-dark">{r.title}</span>{/if}</p>
							<p class="text-xs text-grey3">{r.persona}, {day(r.createdAt)}{r.extreme ? ' · with extreme prejudice' : ''}</p>
						</div>
						{#if !r.extreme}
							<button type="button" disabled={busy} onclick={() => send(`/api/texts/${r.textId}/repress`, { action: 'unrenounce', personaId: r.personaId })} class="rounded-md border border-taupe3 px-3 py-1 hover:bg-taupe2">Undo</button>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
