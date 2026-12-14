<!-- A character's attribute sets, in its detail window: add a set, take one off (which deletes the values it held), and
     set a value for each attribute. Each value saves when its field is left or its box ticked. -->
<script>
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { LIMITS } from '#lib/limits.js';
	import IconButton from '#lib/components/IconButton.svelte';
	import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
	import { Plus, Trash } from '@boxicons/svelte';

	/** @type {{ character: any, sets: any[] }} */
	let { character, sets } = $props();

	const assigned = $derived(character.setIds.map((/** @type {string} */ id) => sets.find((s) => s.id === id)).filter(Boolean));
	const available = $derived(sets.filter((s) => !character.setIds.includes(s.id)));
	/** @type {{ title: string, message: string, confirm: string, run: () => void } | null} */
	let confirmation = $state(null);
	/** @type {Record<string, HTMLFormElement | undefined>} */
	let forms = $state({});
	let pick = $state('');

	const done = () => async (/** @type {{ update: Function }} */ { update }) => {
		await update({ reset: false });
		await invalidateAll();
	};
	/** @param {HTMLFormElement | null} form */
	const save = (form) => form?.requestSubmit();
	/** @param {string} id */
	const value = (id) => character.values[id] ?? { number: null, maximum: null, flag: null, text: null };
</script>

<div class="flex flex-col gap-2">
	<span class="px-2 text-grey3">Attribute sets ({assigned.length})</span>
	<p class="px-2 text-xs text-grey3">An attribute set gives the character a value for each attribute in it, so one character can be used in games with different sets. Values save when you leave a field. A number can be left empty. A variable number is the current value over its maximum.</p>
	{#each assigned as s (s.id)}
		<details open class="rounded-md bg-taupe2 p-2">
			<summary class="cursor-pointer font-medium">{s.name} <span class="font-normal text-grey3">· {s.attributes.length}</span></summary>
			<ul class="mt-1 flex flex-col gap-1">
				{#each s.attributes as a (a.id)}
					{@const v = value(a.id)}
					<li>
						<form method="post" action="?/saveAttributeValue" use:enhance={done} class="flex items-center gap-2">
							<input type="hidden" name="characterId" value={character.id} />
							<input type="hidden" name="attributeId" value={a.id} />
							<label for="v-{character.id}-{a.id}" class="w-2/5 shrink-0 truncate" title={a.description ?? ''}>{a.name}</label>
							{#if a.kind === 'binary'}
								<input id="v-{character.id}-{a.id}" type="checkbox" name="flag" value="1" checked={v.flag === true} onchange={(e) => save(e.currentTarget.form)} />
							{:else if a.kind === 'text'}
								<input id="v-{character.id}-{a.id}" name="text" value={v.text ?? ''} maxlength={LIMITS.attributeText} onchange={(e) => save(e.currentTarget.form)} class="min-w-0 flex-1 rounded-md px-2 py-0.5" />
							{:else}
								<input id="v-{character.id}-{a.id}" name="number" value={v.number ?? ''} inputmode="numeric" placeholder={a.kind === 'variable' ? 'now' : ''} onchange={(e) => save(e.currentTarget.form)} class="w-20 rounded-md px-2 py-0.5" />
								{#if a.kind === 'fixed' && a.maximum !== null}
									<span class="text-grey3">/{a.maximum}</span>
								{:else if a.kind === 'variable'}
									<span class="text-grey3">/</span>
									<input name="maximum" value={v.maximum ?? ''} inputmode="numeric" placeholder={a.maximum ?? 'max'} aria-label="{a.name} maximum" onchange={(e) => save(e.currentTarget.form)} class="w-20 rounded-md px-2 py-0.5" />
								{/if}
							{/if}
						</form>
					</li>
				{/each}
			</ul>
			<div class="mt-2 flex items-center justify-between gap-2">
				<span class="text-xs text-grey3">Taking the set off deletes this character's values for it.</span>
				<form method="post" action="?/unassignAttributeSet" use:enhance={done} bind:this={forms[s.id]}>
					<input type="hidden" name="characterId" value={character.id} />
					<input type="hidden" name="setId" value={s.id} />
					<IconButton
						icon={Trash}
						label="Take this set off the character"
						onclick={() => (confirmation = { title: `Take ${s.name} off ${character.name}?`, message: 'The values this character has for it are deleted.', confirm: 'Take off', run: () => forms[s.id]?.requestSubmit() })}
					/>
				</form>
			</div>
		</details>
	{/each}
	{#if available.length}
		<form method="post" action="?/assignAttributeSet" use:enhance={() => async ({ update }) => { await update({ reset: false }); await invalidateAll(); pick = ''; }} class="flex items-center gap-2">
			<input type="hidden" name="characterId" value={character.id} />
			<select name="setId" bind:value={pick} aria-label="Attribute set to add" class="min-w-0 flex-1 rounded-md px-2 py-1">
				<option value="">Add an attribute set…</option>
				{#each available as s (s.id)}<option value={s.id}>{s.name}{s.stock ? ' (stock)' : ''}</option>{/each}
			</select>
			<IconButton icon={Plus} label="Add the set to this character" type="submit" disabled={!pick} />
		</form>
	{:else if !assigned.length}
		<p class="px-2 text-xs text-grey3">No attribute sets yet. Make one in the Attribute sets tab.</p>
	{/if}
</div>

<ConfirmDialog bind:request={confirmation} />
