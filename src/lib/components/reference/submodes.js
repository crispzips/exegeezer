import { Wikipedia } from '@boxicons/svelte';
import AshIcon from '#lib/components/icons/AshIcon.svelte';
import DictionaryIcon from '#lib/components/icons/DictionaryIcon.svelte';
import ThesaurusIcon from '#lib/components/icons/ThesaurusIcon.svelte';

/**
 * Each reference submode's name and icon (the menu's). The thesaurus's, dictionary's and archaic words' are a capital T, D and Æ (Ash) in Wikipedia's serif style.
 * @type {Record<import('#lib/reference.svelte.js').Submode, { name: string, Icon: any }>}
 */
export const REFERENCE = {
	thesaurus: { name: 'Thesaurus', Icon: ThesaurusIcon },
	dictionary: { name: 'Dictionary', Icon: DictionaryIcon },
	wikipedia: { name: 'Wikipedia', Icon: Wikipedia },
	archaic: { name: 'Archaic words', Icon: AshIcon }
};
