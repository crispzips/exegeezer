import { Hourglass, Wikipedia } from '@boxicons/svelte';
import DictionaryIcon from '#lib/components/icons/DictionaryIcon.svelte';
import ThesaurusIcon from '#lib/components/icons/ThesaurusIcon.svelte';

/**
 * Each reference submode's name and icon (the menu's). The thesaurus's and dictionary's are a capital T and D in Wikipedia's serif style.
 * @type {Record<import('#lib/reference.svelte.js').Submode, { name: string, Icon: any }>}
 */
export const REFERENCE = {
	thesaurus: { name: 'Thesaurus', Icon: ThesaurusIcon },
	dictionary: { name: 'Dictionary', Icon: DictionaryIcon },
	wikipedia: { name: 'Wikipedia', Icon: Wikipedia },
	archaic: { name: 'Archaic words', Icon: Hourglass }
};
