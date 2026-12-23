/// What a table is currently filtered by, and how to undo each part.
///
/// Lives here rather than in `FilterChips.svelte`: a type exported from a component's instance
/// script only resolves because the Svelte language tooling hoists it, and `export` there means
/// "prop" to everything else.
export type ActiveFilter = { label: string; color?: string | null; clear: () => void };

/// Adding or removing one option of a multiple-choice filter. Copied into four tables before it
/// was worth a home.
export const toggleOption = (selected: string[], id: string) =>
	selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id];

/// From how many options on a picker gets a search field. Fewer are taken in at a glance, and a
/// field above two checkboxes is more to read than the checkboxes.
export const SEARCHABLE_FROM = 8;

/// The options whose name contains what was typed, in the order they came. Anywhere in the name
/// rather than at its start: somebody else's account reads "Krösus / Girokonto".
export const matchingOptions = <T extends { name: string }>(options: T[], query: string): T[] => {
	const needle = query.trim().toLocaleLowerCase('de');
	return options.filter((option) => option.name.toLocaleLowerCase('de').includes(needle));
};
