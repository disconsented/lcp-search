/** Turns loaded packs into searchable entries and renders them as HTML. */
import coreStatuses from '@massif/lancer-data/lib/statuses.json';
import coreTags from '@massif/lancer-data/lib/tags.json';
import type { PackFiles } from './zip';
import { escape, sanitize, toPlain } from './html';

export interface Pack {
	/** `name@version`, so that a second copy replaces the first. */
	key: string;
	name: string;
	version: string;
	/** Modification time of the source file. */
	modified: number;
	files: PackFiles;
}

/** 0 shows every tier. */
export type Tier = 0 | 1 | 2 | 3;

type Obj = Record<string, unknown>;

export interface Entry {
	key: string;
	pack: Pack;
	/** True if no newer version of this pack is loaded. */
	latest: boolean;
	kind: string;
	name: string;
	/** NPC feature type, or weapon type and so on. */
	type: string;
	role: string;
	owner: string;
	record: Obj;
	/** Plain text of the body, all tiers. */
	text: string;
}

export interface Index {
	entries: Entry[];
	render: (entry: Entry, tier?: Tier) => string;
}

const featureTypes = new Set(['trait', 'system', 'reaction', 'tech', 'weapon']);
const capitalise = (s: string) => s.replace(/^./, (c) => c.toUpperCase());
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

const listKinds: Record<string, string> = {
	'frames.json': 'Frame',
	'weapons.json': 'Mech weapon',
	'systems.json': 'System',
	'mods.json': 'Mod',
	'talents.json': 'Talent',
	'core_bonuses.json': 'Core bonus',
	'pilot_gear.json': 'Pilot gear',
	'reserves.json': 'Reserve',
	'bonds.json': 'Bond',
	'backgrounds.json': 'Background',
	'statuses.json': 'Status',
	'tags.json': 'Tag',
	'environments.json': 'Environment',
	'sitreps.json': 'Sitrep',
	'tables.json': 'Table',
	'eidolon_layers.json': 'Eidolon layer',
	'actions.json': 'Action',
	'downtime_actions.json': 'Action',
	'npc_classes.json': 'NPC class',
	'npc_templates.json': 'NPC template',
	'npc_features.json': 'NPC feature'
};

export const corePack: Pack = {
	key: 'core',
	name: 'Lancer core tags and statuses',
	version: '',
	modified: 0,
	files: { 'statuses.json': coreStatuses, 'tags.json': coreTags }
};

export const compareVersions = (a: string, b: string) =>
	a.localeCompare(b, undefined, { numeric: true });

/** Keys that hold no rules text. */
const hidden = new Set([
	...['id', 'name', 'origin', 'locked', 'base', 'template', 'data_type', 'icon', 'icon_url'],
	...['image_url', 'y_pos', 'license_id', 'talent_id', 'talent_item', 'hidden', 'filter_ignore'],
	...['base_features', 'optional_features', 'aptitude']
]);

/** Order of the keys that matter most. Other keys follow in file order. */
const order = [
	...['role', 'info', 'stats', 'tags', 'range', 'damage', 'attack_bonus', 'accuracy', 'attacks'],
	...['trigger', 'effect', 'on_attack', 'on_hit', 'on_crit', 'on_miss']
];
const rank = (k: string) => (order.indexOf(k) + 1 || order.length + 1) - 1;

const labels: Record<string, string> = {
	sp: 'SP',
	hp: 'HP',
	edef: 'E-Defense',
	evade: 'Evasion',
	heatcap: 'Heat cap'
};
const label = (k: string) => labels[k] ?? capitalise(k.replace(/_/g, ' '));

/** `4/6/8`, one value if all tiers agree, or the value for one tier. */
function tiered(value: unknown, tier: Tier): string {
	if (!Array.isArray(value)) return String(value ?? '');
	const one = (v: unknown) => (Array.isArray(v) ? v.join(' or ') : String(v));
	if (value.length === 3) {
		if (tier) return one(value[tier - 1]);
		const all = value.map(one);
		return new Set(all).size === 1 ? all[0] : all.join('/');
	}
	return value.map(one).join(', ');
}

/** Resolves `{5/7/9}` in prose for one tier. */
const braces = (text: string, tier: Tier) =>
	tier
		? text.replace(
				/\{([^{}/]+)\/([^{}/]+)\/([^{}/]+)\}/g,
				(_, ...v: string[]) => v[tier - 1] as string
			)
		: text;

export function buildIndex(loaded: Pack[]): Index {
	const packs = [...loaded, corePack];
	const newest = new Map<string, string>();
	for (const p of packs) {
		const seen = newest.get(p.name);
		if (seen === undefined || compareVersions(p.version, seen) > 0) newest.set(p.name, p.version);
	}

	const names = new Map<string, string>();
	const entries: Entry[] = [];

	for (const pack of packs) {
		const found: { file: string; kind: string; record: Obj; fileHead?: Obj }[] = [];
		const heads = new Map<string, Obj>();
		const owners = new Map<string, Obj>();
		for (const [file, data] of Object.entries(pack.files)) {
			if (file === 'lcp_manifest.json') continue;
			const collection = /^npc([ct])_/.exec(file);
			const records = (Array.isArray(data) ? data : [data]).filter(isObj);
			// In V3 a collection file is one class or template plus its features.
			const isFeature = (r: Obj) => featureTypes.has(str(r.type).toLowerCase());
			const fileHead = collection ? records.find((r) => !isFeature(r)) : undefined;
			for (const record of records) {
				let kind = listKinds[file] ?? label(file.replace(/\.json$/, ''));
				if (collection) {
					kind = isFeature(record)
						? 'NPC feature'
						: collection[1] === 'c'
							? 'NPC class'
							: 'NPC template';
				}
				found.push({ file, kind, record, fileHead });
				const id = str(record.id);
				const name = str(record.name) || str(record.title);
				if (id && name) names.set(id, name);
				if (kind === 'NPC class' || kind === 'NPC template') {
					heads.set(id, record);
					for (const key of ['base_features', 'optional_features']) {
						const list = record[key];
						if (Array.isArray(list)) for (const f of list) owners.set(String(f), record);
					}
				}
			}
		}
		for (const [i, { file, kind, record, fileHead }] of found.entries()) {
			const origin = record.origin;
			const head =
				kind === 'NPC feature'
					? (fileHead ?? owners.get(str(record.id)) ?? heads.get(str(origin)))
					: undefined;
			entries.push({
				key: `${pack.key}/${file}/${i}`,
				pack,
				latest: newest.get(pack.name) === pack.version,
				kind,
				// A tag on its own has no value to fill in.
				name: (str(record.name) || str(record.title) || str(record.id) || kind).replace(
					/\{VAL\}/g,
					'X'
				),
				type: capitalise(str(record.type)),
				role: str((head ?? record).role).toLowerCase(),
				owner: str(head?.name) || (isObj(origin) ? str(origin.name) : ''),
				record,
				text: ''
			});
		}
	}

	const named = (id: string) => names.get(id) ?? id;

	function tags(value: unknown[], tier: Tier): string {
		return value
			.filter(isObj)
			.map((t) => {
				const name = named(str(t.id));
				if (t.val === undefined) return name.replace(/\s*\{VAL\}/g, '');
				const val = tiered(t.val, tier);
				return name.includes('{VAL}') ? name.replace(/\{VAL\}/g, val) : `${name} ${val}`;
			})
			.join(', ');
	}

	function damage(value: unknown[], tier: Tier): string {
		return value
			.map((d) =>
				isObj(d) ? `${tiered(d.val ?? d.damage, tier)} ${str(d.type)}`.trim() : String(d)
			)
			.join(' + ');
	}

	function inline(value: unknown, tier: Tier): string {
		if (typeof value === 'string') return sanitize(braces(named(value), tier));
		return escape(String(value));
	}

	function field(key: string, value: unknown, tier: Tier): string {
		if (value === undefined || value === null || value === '' || value === false) return '';
		const title = `<b>${escape(label(key))}</b>`;
		if (value === true) return `<p>${title}</p>`;
		if (Array.isArray(value)) {
			if (!value.length) return '';
			if (/tags$/.test(key)) return `<p>${title}: ${escape(tags(value, tier))}</p>`;
			if (/damage$/.test(key)) return `<p>${title}: ${escape(damage(value, tier))}</p>`;
			if (key === 'range') {
				const ranges = value.filter(isObj).map((r) => `${str(r.type)} ${tiered(r.val, tier)}`);
				return `<p>${title}: ${escape(ranges.join(', '))}</p>`;
			}
			if (value.every(isObj))
				return `<h4>${escape(label(key))}</h4>${value.map((v) => object(v as Obj, tier)).join('')}`;
			if (value.every((v) => typeof v === 'number' || Array.isArray(v)))
				return `<p>${title}: ${escape(tiered(value, tier))}</p>`;
			return `<p>${title}</p><ul>${value.map((v) => `<li>${inline(v, tier)}</li>`).join('')}</ul>`;
		}
		if (isObj(value)) {
			const body = object(value, tier);
			return body && `<h4>${escape(label(key))}</h4>${body}`;
		}
		const html = inline(value, tier);
		// Block markup cannot sit inside a paragraph.
		return /<(p|ul|ol|table|h3|h4)>/.test(html)
			? `<p>${title}:</p>${html}`
			: `<p>${title}: ${html}</p>`;
	}

	function object(o: Obj, tier: Tier): string {
		const head = str(o.name) || str(o.title);
		const keys = Object.keys(o)
			.filter((k) => !hidden.has(k) && !(head && k === 'title'))
			.sort((a, b) => rank(a) - rank(b));
		return (
			(head ? `<p><b>${sanitize(head)}</b></p>` : '') +
			keys.map((k) => field(k, o[k], tier)).join('')
		);
	}

	const render = (entry: Entry, tier: Tier = 0) => {
		const { name: _name, title: _title, ...rest } = entry.record;
		// The subtitle already gives the feature type.
		if (entry.kind === 'NPC feature') delete rest.type;
		const html = object(rest, tier);
		return entry.kind === 'Tag' ? html.replace(/\{VAL\}/g, 'X') : html;
	};
	for (const entry of entries) entry.text = toPlain(render(entry));
	return { entries, render };
}

/** `Weapon · Ace (NPC class) · Lancer CORE NPCs 2.0.5` */
export function subtitle(e: Entry): string {
	return [what(e), packName(e)].join(' · ');
}

/** `NPC weapon · Ace` */
export function what(e: Entry): string {
	const kind = e.kind === 'NPC feature' && e.type ? `NPC ${e.type.toLowerCase()}` : e.kind;
	return [kind, e.owner].filter(Boolean).join(' · ');
}

export const packName = (e: Entry) => `${e.pack.name} ${e.pack.version}`.trim();
