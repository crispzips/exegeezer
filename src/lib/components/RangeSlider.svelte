<!-- A slider with two thumbs, for a range filter: the smallest and the largest the list is to show, between the `min` and `max` its rows have.
     `lo` and `hi` are what the filter is set to, as text ('' for no limit: a thumb at its end of the slider means no limit). -->
<script>
	/** @type {{ min: number, max: number, lo: string, hi: string, label: string, onchange: (lo: string, hi: string) => void }} */
	let { min, max, lo, hi, label, onchange } = $props();

	const low = $derived(lo === '' ? min : Math.min(Math.max(Number(lo), min), max));
	const high = $derived(hi === '' ? max : Math.min(Math.max(Number(hi), min), max));
	const at = (/** @type {number} */ n) => (max > min ? ((n - min) / (max - min)) * 100 : 0);
	// (a thumb at an end of the track is drawn from the thumb's centre, which the track's padding of half a thumb allows for)
	const send = (/** @type {number} */ a, /** @type {number} */ b) => onchange(a <= min ? '' : String(a), b >= max ? '' : String(b));
</script>

<div class="dual-range" style:--lo="{at(low)}%" style:--hi="{at(high)}%">
	<input type="range" {min} {max} step="1" value={low} aria-label="{label}: smallest" oninput={(e) => send(Math.min(Number(e.currentTarget.value), high), high)} />
	<input type="range" {min} {max} step="1" value={high} aria-label="{label}: largest" oninput={(e) => send(low, Math.max(Number(e.currentTarget.value), low))} />
</div>
