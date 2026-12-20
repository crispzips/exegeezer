import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * The icon sets other than Boxicons that the admin Icons tab offers, each read from its npm package's own files:
 * Tabler (@tabler/icons, MIT: outline and filled; its icons.json gives each icon's tags) and Lucide (lucide-static, ISC: outline; tags.json gives its tags).
 * The browser is shown the list only; each icon's drawing is fetched as an svg, one at a time, as it scrolls into view (see svg() below).
 * @typedef {{ set: 'tabler' | 'lucide', name: string, packs: string[], tags: string[] }} SetIcon
 */

/** the style folder of each set's svg files; a pack is the Icons tab's name for a style ('basic' = outline) */
const FOLDERS = {
	tabler: { dir: 'node_modules/@tabler/icons/icons', styles: { basic: 'outline', filled: 'filled' } },
	lucide: { dir: 'node_modules/lucide-static/icons', styles: { basic: '' } }
};

/** @type {Promise<SetIcon[]> | undefined} */
let kept;

export function iconSets() {
	kept ??= (async () => {
		const root = process.cwd();
		const tabler = JSON.parse(await readFile(join(root, 'node_modules/@tabler/icons/icons.json'), 'utf8'));
		const lucide = JSON.parse(await readFile(join(root, 'node_modules/lucide-static/tags.json'), 'utf8'));
		/** @type {SetIcon[]} */
		const all = [];
		for (const [name, info] of Object.entries(tabler)) {
			const styles = info.styles ?? {};
			const packs = [styles.outline && 'basic', styles.filled && 'filled'].filter(Boolean);
			if (packs.length) all.push({ set: 'tabler', name, packs, tags: (info.tags ?? []).map(String) });
		}
		const lucideFiles = (await readdir(join(root, FOLDERS.lucide.dir))).filter((f) => f.endsWith('.svg')).map((f) => f.replace(/\.svg$/, ''));
		for (const name of lucideFiles) all.push({ set: 'lucide', name, packs: ['basic'], tags: (lucide[name] ?? []).map(String) });
		return all.sort((a, b) => a.name.localeCompare(b.name));
	})().catch((err) => {
		kept = undefined;
		throw err;
	});
	return kept;
}

/**
 * One icon's svg source, or null when the set, name or style is unknown (names are checked, so nothing outside the package can be read).
 * @param {string} set @param {string} name @param {string} pack
 */
export async function svg(set, name, pack) {
	const folder = set === 'tabler' || set === 'lucide' ? FOLDERS[set] : undefined;
	if (!folder || !/^[a-z0-9-]+$/.test(name) || !(pack in folder.styles)) return null;
	const file = join(process.cwd(), folder.dir, folder.styles[/** @type {'basic'} */ (pack)], `${name}.svg`);
	try {
		return await readFile(file, 'utf8');
	} catch {
		return null;
	}
}
