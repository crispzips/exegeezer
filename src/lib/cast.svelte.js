import { findSpeakers } from '#lib/utilities/speakers.js';

/**
 * The question asked of a text being imported (`CastDialog`, mounted once in the root layout): does it have characters to
 * be found and given their speeches? On yes, the speakers are read from its labels (speakers.js), a character is made for
 * each, and each speech is given to its one.
 */
class CastQuestion {
	/** what is being asked, or (with `notice`) what the user is being told
	 * @type {{ notice: string, answer: (yes: boolean) => void } | null} */
	request = $state(null);

	/** @param {string} [notice] @returns {Promise<boolean>} */
	ask(notice = '') {
		this.request?.answer(false);
		return new Promise((resolve) => {
			this.request = { notice, answer: resolve };
		});
	}

	/** @param {boolean} yes */
	answer(yes) {
		const r = this.request;
		this.request = null;
		r?.answer(yes);
	}

	/**
	 * Ask, and on yes give the paragraphs their characters. The paragraphs come back unchanged on no, or when no one is found.
	 * @template {{ text: string, level: number }} T
	 * @param {T[]} paragraphs what is being imported
	 * @param {string} title its title, which each character's story names
	 * @returns {Promise<(T & { characterId?: string })[]>}
	 */
	async offer(paragraphs, title) {
		if (!(await this.ask())) return paragraphs;
		const found = findSpeakers(paragraphs);
		if (!found.speakers.length) {
			await this.ask('No speakers were found, so the text comes in without characters. Speakers are found only where each speech is labelled with a name.');
			return paragraphs;
		}
		try {
			const res = await fetch('/api/characters/cast', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ title: (title || 'Untitled').slice(0, 200), characters: found.speakers.slice(0, 200) })
			});
			if (!res.ok) throw new Error(`${res.status}`);
			const { ids } = await res.json();
			return found.paragraphs.map(({ speaker, ...p }) => /** @type {T & { characterId?: string }} */ (speaker && ids[speaker] ? { ...p, characterId: ids[speaker] } : p));
		} catch (err) {
			console.warn('Could not make the characters', err);
			await this.ask('The characters could not be saved, so the text comes in without them.');
			return paragraphs;
		}
	}
}

export const cast = new CastQuestion();
