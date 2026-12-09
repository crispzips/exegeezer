import { goto } from '$app/navigation';
import { page } from '$app/state';
import { SECTION_BY_ID, TREE } from '#lib/docs/sections.js';

/**
 * Following a link to the documentation. The documentation is a text like any other, open in a tab of Superscript (see
 * `Tabs.openHelp`); this opens it at a section from anywhere: a label or a keyword in a tooltip.
 */
class Help {
	/** set by the tabs while Superscript is open: opens the Help tab at a section
	 * @type {((section: string) => Promise<void>) | null} */
	opener = null;

	/** @param {string} id a section's id */
	goToSection = async (id) => {
		if (!SECTION_BY_ID.has(id)) id = TREE[0].id;
		// elsewhere in the app: Superscript opens at the section
		if (page.url.pathname !== '/exejeeze' || !this.opener) return void (await goto(`/exejeeze?help=${id}`));
		// a window open over the page would hide the tab, so it is closed (what was typed in it is lost)
		for (const d of document.querySelectorAll('dialog[open]')) /** @type {HTMLDialogElement} */ (d).close();
		await this.opener(id);
	};
}

export const help = new Help();
