// npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { castEntries, speechSpeakers, voiceSpeeches } from './dracor-cast.js';

const XML = `<TEI><teiHeader/><text><front><castList><castGroup>
<castItem sameAs="#Egeon_Err"><role><name>Egeon</name></role><roleDesc> a merchant from Syracuse </roleDesc></castItem>
<castItem sameAs="#Duke_Err"><role>Solinus, <name>Duke</name> of Ephesus</role></castItem>
</castGroup></castList></front><body><div type="act"><div type="scene">
<sp xml:id="sp-1" who="#Duke_Err"><speaker>DUKE</speaker><l>Proceed.</l></sp>
<stage>Enter</stage>
<sp xml:id="sp-2" who="#Egeon_Err #Duke_Err"><speaker>BOTH</speaker><l>Aye.</l></sp>
<sp xml:id="sp-3"><speaker>?</speaker><l>Who?</l></sp>
</div></div></body></text></TEI>`;

test('speeches name their speakers, in order, and shared or unnamed ones have no single speaker', () => {
	assert.deepEqual(speechSpeakers(XML), [['Duke_Err'], ['Egeon_Err', 'Duke_Err'], []]);
});

test('the cast list gives each character its role and description', () => {
	const c = castEntries(XML);
	assert.deepEqual(c.get('Egeon_Err'), { role: 'Egeon', description: 'a merchant from Syracuse' });
	assert.deepEqual(c.get('Duke_Err'), { role: 'Solinus, Duke of Ephesus', description: '' });
});

test('speech paragraphs are voiced in order, only when the counts agree', () => {
	const paras = [{ text: '# Act', level: 1 }, { text: '**DUKE** Proceed.', level: 0 }, { text: '*Enter*', level: 0 }, { text: '**BOTH** Aye.', level: 0 }, { text: '**?** Who?', level: 0 }];
	const r = voiceSpeeches(paras, speechSpeakers(XML), new Map([['Duke_Err', 'c-duke'], ['Egeon_Err', 'c-egeon']]));
	assert.deepEqual(r?.items.map((p) => /** @type {any} */ (p).characterId), [undefined, 'c-duke', undefined, undefined, undefined]);
	assert.deepEqual([r?.speeches, r?.voiced, r?.shared], [3, 1, 1]);
	assert.equal(voiceSpeeches(paras.slice(0, 3), speechSpeakers(XML), new Map()), null);
});
