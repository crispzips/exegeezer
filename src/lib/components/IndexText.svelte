<!-- a paragraph of an index, glossary or list of abbreviations, its terms made links to the paragraphs that have them (see bookIndex.js) -->
<script>
	import { readBlock } from '#lib/utilities/blockText.js';

	/** @type {{ html: string, entries: import('#lib/utilities/bookIndex.js').Entry[], onterm: (query: string) => void, class?: string }} */
	let { html, entries, onterm, class: style = '' } = $props();

	/** what is shown is written and linked here, so that Svelte has no nodes in it to lose @param {HTMLElement} node */
	function linked(node) {
		node.innerHTML = html;
		const { text, range } = readBlock(node);
		/** where a term is, from a place on: a leading one only where a line begins */
		const place = (/** @type {string} */ label, /** @type {number} */ from, /** @type {boolean | undefined} */ lead) => {
			let i = text.indexOf(label, from);
			while (lead && i >= 0 && text.slice(text.lastIndexOf('\n', i) + 1, i).trim()) i = text.indexOf(label, i + 1);
			return i;
		};
		// (each term is looked for after the one before it, in the order the list has them)
		let at = 0;
		const found = entries.flatMap(({ label, query, lead }) => {
			const from = place(label, at, lead);
			if (from < 0) return [];
			at = from + label.length;
			return query ? [{ range: range(from, at), query }] : [];
		});
		// (from the end, so that the places of those not yet linked stay as they were)
		for (const { range: r, query } of found.reverse()) {
			const link = document.createElement('button');
			link.type = 'button';
			link.className = 'cursor-pointer text-left text-accent underline underline-offset-2';
			link.append(r.extractContents());
			link.onclick = (e) => {
				e.stopPropagation();
				onterm(query);
			};
			r.insertNode(link);
		}
	}
</script>

<div class={style} {@attach linked}></div>
