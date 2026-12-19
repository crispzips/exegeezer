<!-- The hover card of the marked words (see termCards.svelte.js): every submode that marks the word hovered has its part in it -->
<script>
    import { cards, closeAll } from './termCards.svelte.js';

    const parts = $derived(Object.values(cards.parts).sort((a, b) => a.order - b.order));
    const first = $derived(parts[0]);
</script>

{#if first}
    <div
        data-term-card
        role="tooltip"
        onpointerleave={closeAll}
        class="fixed z-[60] w-80 overflow-y-auto rounded-2xl border border-taupe3 bg-taupe1 p-4 text-sm text-taupe5 shadow-lg"
        style="max-height: {(first.below ? window.innerHeight - first.y : first.y) - 12}px; left: clamp(8px, calc({first.x}px - 10rem), calc(100vw - 20.5rem)); {first.below ? `top: ${first.y + 4}px` : `bottom: ${window.innerHeight - first.y + 4}px`}"
    >
        {#each parts as part, i (part.order)}
            <div class={i ? 'mt-3 border-t border-taupe3 pt-3' : ''}>{@render part.render(part.data)}</div>
        {/each}
    </div>
{/if}
