import { cleanMarkdown } from '#lib/utilities/cleanMarkdown.js';
import { splitParagraphs } from '#lib/utilities/splitParagraphs.js';
import { bundleDangling } from '#lib/utilities/typedSections.js';
import { toItems, withFrontmatter } from '#lib/monocle/items.js';
import { shareAlike } from '#lib/shareAlike.svelte.js';
import { cast } from '#lib/cast.svelte.js';

/**
 * Save a text chosen from an outside library as a text being previewed (status "pre-import": the user's own, private and
 * unchangeable, thrown away unless claimed in Superscript). The same preparation as a text loaded into the Monocle.
 * @param {{ title: string, markdown: string, details: Record<string, string>[] }} t
 * @returns {Promise<string | null>} the new text's id; null when the user would not accept the work's licence
 */
export async function savePreview({ title, markdown, details }) {
	// the text takes the licence of any ShareAlike work it comes from (see licenses.js)
	if (!(await shareAlike.agree([], details))) return null;
	let list = splitParagraphs(cleanMarkdown(markdown), true).map((p, i) => ({ ...p, id: crypto.randomUUID(), originalIndex: i }));
	// text above the first header goes into a Frontmatter section
	if (list[0] && (list[0].level ?? 0) === 0 && list.some((p) => (p.level ?? 0) > 0)) list = withFrontmatter(list);
	list = await cast.offer(bundleDangling(list), title);
	const res = await fetch('/api/texts', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ title: title.slice(0, 200), status: 'pre-import', items: toItems(list), importedDetails: details })
	});
	if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? `Something went wrong (${res.status}).`);
	return (await res.json()).id;
}
