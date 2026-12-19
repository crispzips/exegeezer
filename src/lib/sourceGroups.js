/** The outside sources by kind, as the source list shows them: each group's name and its sources, in the order shown. A source in no group is shown last, under "Other". */
export const SOURCE_GROUPS = [
	{ id: 'misc', name: 'Misc', members: ['internet-archive', 'wikisource', 'wikibooks', 'gutenberg', 'standard-ebooks', 'eebo', 'hathitrust', 'zenodo'] },
	{ id: 'classical', name: 'Classical', members: ['perseus', 'openiti', 'suttacentral', 'kanripo', 'gretil', 'sarit'] },
	{ id: 'literary', name: 'Literary', members: ['poetrydb', 'dracor', 'datasworn', 'cairn'] },
	{ id: 'government', name: 'Government', members: ['federal-register', 'ecfr'] },
	{ id: 'coding', name: 'Coding', members: ['devdocs', 'markdown-docs'] },
	{ id: 'scitechmed', name: 'SciTechMed', members: ['pubmed', 'arxiv', 'wellcome'] }
];

/**
 * The sources cut into groups, in order, leaving out empty ones.
 * @template {{ id: string }} S
 * @param {S[]} sources
 * @returns {{ id: string, name: string, sources: S[] }[]}
 */
export function groupSources(sources) {
	const known = new Set(SOURCE_GROUPS.flatMap((g) => g.members));
	const groups = SOURCE_GROUPS.map((g) => ({ id: g.id, name: g.name, sources: g.members.flatMap((id) => sources.find((s) => s.id === id) ?? []) }));
	groups.push({ id: 'other', name: 'Other', sources: sources.filter((s) => !known.has(s.id)) });
	return groups.filter((g) => g.sources.length);
}
