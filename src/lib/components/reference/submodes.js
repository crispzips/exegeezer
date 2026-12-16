import { Hourglass, Wikipedia } from '@boxicons/svelte';
import ThesaurusIcon from '#lib/components/icons/ThesaurusIcon.svelte';

/**
 * Reference mode's submodes: each one's name and icon (the menu's). The thesaurus's is a capital T in Wikipedia's serif style.
 * @type {Record<import('#lib/monocle/settings.svelte.js').ReferenceMode, { name: string, Icon: any }>}
 */
export const REFERENCE = {
	thesaurus: { name: 'Thesaurus', Icon: ThesaurusIcon },
	wikipedia: { name: 'Wikipedia', Icon: Wikipedia },
	archaic: { name: 'Archaic words', Icon: Hourglass }
};
