import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Every icon in the installed @boxicons/svelte, with the styles ("packs": basic = outline, filled, brands) each has. The package
 * names none of this anywhere but in each icon's own file, so the files are read once and the answer kept.
 * @typedef {{ name: string, packs: string[] }} BoxIcon
 * @type {Promise<BoxIcon[]> | undefined}
 */
let kept;

export function boxicons() {
	kept ??= (async () => {
		const dir = join(process.cwd(), 'node_modules/@boxicons/svelte/dist/icons');
		const files = (await readdir(dir)).filter((f) => f.endsWith('.svelte'));
		const icons = await Promise.all(
			files.map(async (f) => {
				const source = await readFile(join(dir, f), 'utf8');
				return { name: f.replace(/\.svelte$/, ''), packs: ['basic', 'filled', 'brands'].filter((p) => source.includes(`"${p}": {`)) };
			})
		);
		return icons.sort((a, b) => a.name.localeCompare(b.name));
	})().catch((err) => {
		kept = undefined;
		throw err;
	});
	return kept;
}
