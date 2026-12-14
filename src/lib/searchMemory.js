import { browser } from '$app/environment';

/**
 * What the Search page remembers for the rest of the user's session (until the browser tab is closed or reloaded):
 * its tab and tables (`page`), and the Outside resources search (`outside`). Coming back from a text's preview, a user's
 * page or anywhere else, by a link or the back button, finds the search as it was left.
 * Only in the browser: on the server this module is shared by every visitor, so it remembers nothing there.
 */
const kept = { page: null, outside: null };

export const searchMemory = {
	/** @type {any} */
	get page() {
		return browser ? kept.page : null;
	},
	set page(v) {
		if (browser) kept.page = v;
	},
	/** @type {any} */
	get outside() {
		return browser ? kept.outside : null;
	},
	set outside(v) {
		if (browser) kept.outside = v;
	}
};
