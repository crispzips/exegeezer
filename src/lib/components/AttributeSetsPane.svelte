<!-- The profile's Attribute sets tab: the user's sets and the stock ones. A set's attributes are flat, of four kinds (fixed
     number, variable number, yes or no, free form). Stock sets are read-only: copy one to change it. -->
<script>
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { LIMITS } from '#lib/limits.js';
	import { KINDS } from '#lib/attributes.js';
	import IconButton from '#lib/components/IconButton.svelte';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import { Plus, Trash, Copy, Slider, Lock, Check } from '@boxicons/svelte';

	/** @type {{ sets: any[], message?: string }} */
	let { sets, message = '' } = $props();

	/** @type {HTMLDialogElement | undefined} */
	let newDialog = $state();
	/** @type {HTMLDialogElement | undefined} */
	let detailDialog = $state();
	let openId = $state('');
	const open = $derived(sets.find((s) => s.id === openId));
	/** @type {{ title: string, message: string, confirm: string, run: () => void } | null} */
	let confirmation = $state(null);
	let busy = $state(false);
	/** the attribute being changed in the form below the list ('' = none, 'new' = a new one) */
	let editingAttribute = $state('');
	let kind = $state('fixed');
	const KIND_HELP = {
		fixed: 'A number that stays as set until someone changes it, such as Strength 14. The limits are optional.',
		variable: 'A number that changes in play, such as health or stress: its current value, out of a maximum each character has. The limits are optional.',
		binary: 'Yes or no, such as proficient or trained.',
		text: 'Words: an aspect, a trait, a note.'
	};

	/** @param {string} id */
	function show(id) {
		openId = id;
		editingAttribute = '';
		detailDialog?.showModal();
	}
	/** @param {any} a */
	function edit(a) {
		editingAttribute = a?.id ?? 'new';
		kind = a?.kind ?? 'fixed';
	}
	const editedAttribute = $derived(open?.attributes.find((/** @type {any} */ a) => a.id === editingAttribute));

	/** A form that runs a server action, then reloads the page's data. */
	const run = () => {
		busy = true;
		return async (/** @type {{ result: any, update: Function }} */ { result, update }) => {
			await update({ reset: false });
			await invalidateAll();
			if (result.type === 'success') {
				if (result.data?.attributeSetCreated) {
					newDialog?.close();
					show(result.data.attributeSetCreated);
				}
				if (result.data?.attributeSetDeleted) detailDialog?.close();
				if (result.data?.attributeSaved) editingAttribute = '';
			}
			busy = false;
		};
	};
	/** @type {Record<string, HTMLFormElement | undefined>} */
	let forms = $state({});

	/** @param {any} a */
	const limits = (a) => (a.minimum !== null || a.maximum !== null ? ` (${a.minimum ?? '…'} to ${a.maximum ?? '…'})` : '');
</script>

<div class="flex items-center justify-between">
	<h2 class="px-1 text-sm font-semibold text-dark">Attribute sets</h2>
	<IconButton icon={Plus} label="Add new attribute set" onclick={() => newDialog?.showModal()} />
</div>
{#if message}<p role="alert" class="mb-2 text-sm text-red">{message}</p>{/if}

{#if sets.length}
	<ul class="mb-3 divide-y divide-taupe3 text-sm">
		{#each sets as s (s.id)}
			<li class="px-1 py-1">
				<button type="button" onclick={() => show(s.id)} class="flex min-h-14 w-full items-center gap-3 rounded-md px-2 py-1 text-left hover:bg-taupe2">
					{#if s.stock}<Lock width={18} height={18} class="shrink-0" aria-hidden="true" />{:else}<Slider width={18} height={18} class="shrink-0" aria-hidden="true" />{/if}
					<span class="min-w-0 flex-1">
						<span class="block truncate font-medium text-dark">{s.name}</span>
						<span class="block truncate text-xs text-grey3">{s.description || s.attributes.map((/** @type {any} */ a) => a.name).join(', ')}</span>
					</span>
					<span class="shrink-0 text-xs text-grey3">{s.attributes.length} {s.attributes.length === 1 ? 'attribute' : 'attributes'} · {s.characters} {s.characters === 1 ? 'character' : 'characters'}</span>
				</button>
			</li>
		{/each}
	</ul>
{:else}
	<p class="my-3 text-sm text-grey3">There are no attribute sets yet.</p>
{/if}

<dialog bind:this={newDialog} onclick={(e) => { if (e.target === newDialog) newDialog?.close(); }} class="m-auto w-[min(92vw,26rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40">
	<form method="post" action="?/createAttributeSet" use:enhance={run} class="flex flex-col gap-3 text-sm">
		<h2 class="text-base font-semibold text-dark">New attribute set</h2>
		<p class="text-xs text-grey3">An attribute set is a list of things a character can have a value for: abilities, skills, health, aspects. Make the set here, add its attributes next, then give the set to any of your characters.</p>
		<input name="name" maxlength={LIMITS.name} placeholder="Name" aria-label="Name" class="rounded-md px-2 py-1" />
		<textarea name="description" maxlength={LIMITS.setDescription} rows="3" placeholder="Description (optional)" aria-label="Description" class="rounded-md px-2 py-1"></textarea>
		<div class="flex justify-end gap-2">
			<button type="button" onclick={() => newDialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Cancel</button>
			<button disabled={busy} class="rounded-md border border-taupe3 bg-taupe2 px-3 py-1.5 font-medium text-dark hover:bg-taupe3 disabled:opacity-50">Create set</button>
		</div>
	</form>
</dialog>

<dialog bind:this={detailDialog} onclick={(e) => { if (e.target === detailDialog) detailDialog?.close(); }} onclose={() => (editingAttribute = '')} class="m-auto w-[min(92vw,34rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40">
	{#if open}
		<div class="flex flex-col gap-3 text-sm">
			{#if open.mine}
				<form method="post" action="?/updateAttributeSet" use:enhance={run} class="flex flex-col gap-2">
					<input type="hidden" name="id" value={open.id} />
					<input name="name" value={open.name} maxlength={LIMITS.name} aria-label="Name" class="rounded-md px-2 py-1 text-lg font-semibold" />
					<textarea name="description" rows="2" maxlength={LIMITS.setDescription} aria-label="Description" placeholder="Description (optional)" class="rounded-md px-2 py-1">{open.description ?? ''}</textarea>
					<div class="flex justify-end"><IconButton icon={Check} label="Save name and description" type="submit" disabled={busy} /></div>
				</form>
			{:else}
				<h2 class="px-2 text-lg font-semibold">{open.name}</h2>
				{#if open.description}<p class="px-2 whitespace-pre-line">{open.description}</p>{/if}
			{/if}
			{#if open.credit || open.licence}
				<p class="px-2 text-xs text-grey3">{open.credit}{#if open.licence} · Licence: {open.licence}{/if}{#if open.source} · <a href={open.source} target="_blank" rel="noopener noreferrer" class="underline">source</a>{/if}</p>
			{/if}
			{#if message}<p role="alert" class="px-2 text-red">{message}</p>{/if}

			<div>
				<span class="px-2 text-grey3">Attributes ({open.attributes.length})</span>
				<p class="px-2 text-xs text-grey3">Each character with this set has one value for each attribute. Deleting an attribute deletes those values.</p>
				{#if open.attributes.length}
					<ul class="mt-1 divide-y divide-taupe3">
						{#each open.attributes as a (a.id)}
							<li class="flex items-center gap-2 px-2 py-1.5">
								<span class="min-w-0 flex-1">
									<span class="block truncate font-medium">{a.name} <span class="font-normal text-grey3">· {KINDS[a.kind]}{limits(a)}</span></span>
									{#if a.description}<span class="block truncate text-xs text-grey3">{a.description}</span>{/if}
								</span>
								{#if open.mine}
									<button type="button" onclick={() => edit(a)} class="rounded-md px-2 py-0.5 text-xs hover:bg-taupe2">Edit</button>
									<form method="post" action="?/deleteAttribute" use:enhance={run} bind:this={forms[a.id]}>
										<input type="hidden" name="id" value={a.id} />
										<IconButton
											icon={Trash}
											label="Delete attribute"
											onclick={() => (confirmation = { title: `Delete ${a.name}?`, message: 'Its value is deleted from every character that has this set.', confirm: 'Delete', run: () => forms[a.id]?.requestSubmit() })}
										/>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<p class="mt-1 px-2 text-xs text-grey3">None yet.</p>
				{/if}
			</div>

			{#if open.mine}
				{#if editingAttribute}
					<form method="post" action="?/saveAttribute" use:enhance={run} class="flex flex-col gap-2 rounded-md bg-taupe2 p-3">
						<input type="hidden" name="setId" value={open.id} />
						<input type="hidden" name="id" value={editedAttribute?.id ?? ''} />
						<input name="name" value={editedAttribute?.name ?? ''} maxlength={LIMITS.name} placeholder="Attribute name" aria-label="Attribute name" class="rounded-md px-2 py-1" />
						<input name="description" value={editedAttribute?.description ?? ''} maxlength={LIMITS.attributeDescription} placeholder="Description (optional)" aria-label="Attribute description" class="rounded-md px-2 py-1" />
						<select name="kind" bind:value={kind} aria-label="Kind" class="rounded-md px-2 py-1">
							{#each Object.entries(KINDS) as [k, label] (k)}<option value={k}>{label}</option>{/each}
						</select>
						<p class="text-xs text-grey3">{KIND_HELP[kind]}</p>
						{#if kind === 'fixed' || kind === 'variable'}
							<div class="flex gap-2">
								<input name="minimum" value={editedAttribute?.minimum ?? ''} inputmode="numeric" placeholder="Minimum (optional)" aria-label="Minimum" class="min-w-0 flex-1 rounded-md px-2 py-1" />
								<input name="maximum" value={editedAttribute?.maximum ?? ''} inputmode="numeric" placeholder="Maximum (optional)" aria-label="Maximum" class="min-w-0 flex-1 rounded-md px-2 py-1" />
							</div>
						{/if}
						<div class="flex justify-end gap-2">
							<button type="button" onclick={() => (editingAttribute = '')} class="rounded-md px-3 py-1.5 hover:bg-taupe3">Cancel</button>
							<button disabled={busy} class="rounded-md border border-taupe3 bg-taupe1 px-3 py-1.5 font-medium hover:bg-taupe3 disabled:opacity-50">{editedAttribute ? 'Save attribute' : 'Add attribute'}</button>
						</div>
					</form>
				{:else}
					<div><IconButton icon={Plus} label="Add attribute" onclick={() => edit(null)} /></div>
				{/if}
			{:else}
				<p class="px-2 text-xs text-grey3">{open.stock ? 'A stock set cannot be changed. Copy it to make one of your own, then change that.' : ''}</p>
			{/if}

			<div class="flex items-center justify-end gap-2">
				<form method="post" action="?/copyAttributeSet" use:enhance={run}>
					<input type="hidden" name="id" value={open.id} />
					<IconButton icon={Copy} label="Copy this set to make one of your own" type="submit" disabled={busy} />
				</form>
				{#if open.mine}
					<form method="post" action="?/deleteAttributeSet" use:enhance={run} bind:this={forms['set']}>
						<input type="hidden" name="id" value={open.id} />
						<IconButton icon={Trash} label="Delete this set" onclick={() => (confirmation = { title: `Delete ${open.name}?`, message: 'The set and its attributes are deleted. A set that characters still have cannot be deleted.', confirm: 'Delete', run: () => forms['set']?.requestSubmit() })} />
					</form>
				{/if}
				<button type="button" onclick={() => detailDialog?.close()} class="rounded-md px-3 py-1.5 hover:bg-taupe2">Close</button>
			</div>
		</div>
	{/if}
</dialog>

<ConfirmDialog bind:request={confirmation} />
