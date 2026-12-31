import type { Entry } from './records';

export interface Query {
	include: string[];
	exclude: string[];
}

const fold = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"');

/** Words and `"phrases"`. A leading `-` excludes. */
export function parseQuery(input: string): Query {
	const query: Query = { include: [], exclude: [] };
	for (const m of fold(input).matchAll(/(-?)(?:"([^"]*)"?|([^\s"]+))/g)) {
		const word = m[2] ?? m[3];
		if (word && word !== '-') query[m[1] ? 'exclude' : 'include'].push(word);
	}
	return query;
}

export interface Filters {
	packs: Set<string>;
	kinds: Set<string>;
	roles: Set<string>;
	types: Set<string>;
	allVersions: boolean;
}

export type Facet = 'kinds' | 'roles' | 'types' | 'packs';

export const facetValue: Record<Facet, (e: Entry) => string> = {
	kinds: (e) => e.kind,
	roles: (e) => e.role,
	types: (e) => (e.kind === 'NPC feature' ? e.type : ''),
	packs: (e) => e.pack.name
};

const facets = Object.keys(facetValue) as Facet[];

/** True if the entry passes every filter except `skip`. */
export const passes = (e: Entry, f: Filters, skip?: Facet) =>
	(f.allVersions || e.latest) &&
	facets.every((k) => k === skip || !f[k].size || f[k].has(facetValue[k](e)));

const haystacks = new WeakMap<Entry, string>();
function haystack(e: Entry) {
	let h = haystacks.get(e);
	if (h === undefined) {
		h = fold(`${e.name}\n${e.owner}\n${e.type}\n${e.text}`);
		haystacks.set(e, h);
	}
	return h;
}

/** Name matches come first. */
export function search(entries: Entry[], query: Query): Entry[] {
	const named = (e: Entry) => query.include.every((w) => fold(e.name).includes(w));
	return entries
		.filter((e) => {
			const h = haystack(e);
			return query.include.every((w) => h.includes(w)) && !query.exclude.some((w) => h.includes(w));
		})
		.sort((a, b) => Number(named(b)) - Number(named(a)) || a.name.localeCompare(b.name));
}

/** A short piece of the text around the first match, cut between words. */
export function snippet(text: string, words: string[], length = 220): string {
	const folded = fold(text);
	const at = words.map((w) => folded.indexOf(w)).filter((i) => i >= 0);
	let from = at.length ? Math.max(0, Math.min(...at) - 60) : 0;
	while (from && !/\s/.test(text[from - 1])) from--;
	let to = Math.min(text.length, from + length);
	while (to < text.length && !/\s/.test(text[to])) to++;
	return `${from ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`;
}
