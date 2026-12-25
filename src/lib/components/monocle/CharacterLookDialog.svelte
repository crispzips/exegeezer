<!-- How a text draws one of its characters: a picture from the web, a colour and initials. Each left unset takes the default, and Reset to default unsets all three. -->
<script>
	import { untrack } from 'svelte';
	import { Check, Undo, X } from '@boxicons/svelte';
	import IconButton from '#lib/components/IconButton.svelte';
	import CharacterChit from '#lib/components/CharacterChit.svelte';
	import { tip } from '#lib/utilities/menuTip.svelte.js';
	import { CHARACTER_HUES } from '#lib/utilities/characterHues.js';
	import { MAX_IMAGE_URL, MAX_INITIALS, characterLooks, cssColor, parseLook } from '#lib/utilities/characterLooks.js';

	/** @typedef {{ id: string, name: string, speeches: number, image?: string | null, color?: string | null, initials?: string | null }} CastMember */
	/**
	 * @type {{
	 *   textId: string, character: CastMember, characters: CastMember[],
	 *   onsaved: (look: { image: string | null, color: string | null, initials: string | null }) => void,
	 *   onclose: () => void
	 * }}
	 */
	let { textId, character, characters, onsaved, onclose } = $props();

	let image = $state(untrack(() => character.image ?? ''));
	let color = $state(untrack(() => character.color ?? ''));
	let initials = $state(untrack(() => character.initials ?? ''));
	let problem = $state('');
	let saving = $state(false);

	/** the character as drawn with what is in the form, and with nothing set */
	const drawn = (/** @type {Partial<CastMember>} */ set) => characterLooks(characters.map((c) => (c.id === character.id ? { ...c, ...set } : c))).get(character.id);
	const preview = $derived(drawn({ image: parseLook({ image })?.image ?? null, color: color || null, initials: initials.trim() || null }));
	const usual = $derived(drawn({ image: null, color: null, initials: null }));

	/** @type {HTMLDialogElement | undefined} */
	let dialogEl = $state();
	$effect(() => {
		if (dialogEl && !dialogEl.open) dialogEl.showModal();
	});

	/** @param {SubmitEvent} e */
	async function save(e) {
		e.preventDefault();
		const look = parseLook({ image, color, initials });
		if (!look) {
			problem = 'The picture must be a web address (http or https), and initials at most four letters.';
			return;
		}
		saving = true;
		problem = '';
		const res = await fetch(`/api/texts/${textId}/characters`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ characterId: character.id, ...look }) }).catch(() => null);
		saving = false;
		if (!res?.ok) {
			problem = (await res?.json().catch(() => null))?.message ?? 'That could not be saved. Try again.';
			return;
		}
		onsaved(look);
		dialogEl?.close();
	}

	function reset() {
		image = color = initials = '';
		problem = '';
	}
</script>

<dialog bind:this={dialogEl} onclick={(e) => { if (e.target === dialogEl) dialogEl?.close(); }} {onclose} aria-label="Edit {character.name}" class="m-auto w-[min(92vw,24rem)] rounded-lg border border-taupe2 bg-taupe1 p-5 text-dark backdrop:bg-black/40">
	<form onsubmit={save} class="flex flex-col gap-3 text-sm">
		<div class="flex items-center gap-3">
			{#if preview}<CharacterChit look={preview} size={56} />{/if}
			<h2 class="text-base font-semibold">{character.name}</h2>
		</div>
		<label class="flex flex-col gap-1">Picture (web address)<input type="url" bind:value={image} maxlength={MAX_IMAGE_URL} placeholder="https://…" /></label>
		<div class="flex flex-col gap-1">
			<span>Colour</span>
			<div class="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Colour">
				{#each CHARACTER_HUES as hue (hue)}
					<button type="button" role="radio" aria-checked={(color || usual?.color) === hue} aria-label={hue} use:tip={hue} data-tip-place="below" onclick={() => (color = hue)} class="size-6 rounded-full {(color || usual?.color) === hue ? 'ring-2 ring-offset-2' : ''}" style="background: {cssColor(hue)}"></button>
				{/each}
				<input type="color" aria-label="Another colour" value={color.startsWith('#') ? color : '#888888'} oninput={(e) => (color = e.currentTarget.value)} class="size-8 cursor-pointer {color.startsWith('#') ? 'ring-2' : ''}" />
			</div>
		</div>
		<label class="flex flex-col gap-1">Initials<input type="text" bind:value={initials} maxlength={MAX_INITIALS} placeholder={usual?.initials} class="w-24" /></label>
		{#if problem}<p class="text-red" role="alert">{problem}</p>{/if}
		<div class="flex items-center justify-between gap-2">
			<IconButton icon={Undo} label="Reset to default" place="below" onclick={reset} />
			<div class="flex gap-1">
				<IconButton icon={X} label="Cancel" place="below" onclick={() => dialogEl?.close()} />
				<IconButton icon={Check} label="Save" type="submit" variant="primary" place="below" disabled={saving} />
			</div>
		</div>
	</form>
</dialog>
