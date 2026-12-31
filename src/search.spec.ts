import { strToU8, zipSync } from 'fflate';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { highlight, sanitize, toPlain } from './html';
import { merge, readArchive, type Loaded } from './load';
import { buildIndex, type Pack } from './records';
import { parseQuery, search } from './search';

const loadFixture = (name: string) => {
	const dir = new URL(`../tests/fixtures/${name}/`, import.meta.url);
	return Object.fromEntries(
		readdirSync(dir).map((f) => [f, JSON.parse(readFileSync(new URL(f, dir), 'utf8'))])
	);
};

const pack = (name: string, version: string, files: Pack['files']): Pack => ({
	key: `${name}@${version}`,
	name,
	version,
	modified: 0,
	files
});

const zip = (files: Record<string, unknown>) =>
	zipSync(
		Object.fromEntries(
			Object.entries(files).map(([k, v]) => [
				k,
				v instanceof Uint8Array ? v : strToU8(JSON.stringify(v))
			])
		)
	);

describe('html', () => {
	it('drops unknown tags and attributes, and closes open tags', () => {
		expect(sanitize('<img src=x onerror=a()><b onclick="x">A &amp; <i>B')).toBe(
			'<b>A &amp; <i>B</i></b>'
		);
	});
	it('does not turn entities into markup', () => {
		expect(sanitize('&lt;script&gt;')).toBe('&lt;script&gt;');
		expect(toPlain('<p>a &lt; b</p><ul><li>one</li></ul>')).toBe('a < b\n• one');
	});
	it('marks text and not tags', () => {
		expect(highlight('<b>b</b>', ['b'])).toBe('<b><mark>b</mark></b>');
	});
});

describe.each(['v2-classic', 'v3'])('%s fixture', (name) => {
	const index = buildIndex([pack(name, '1', loadFixture(name))]);
	const features = index.entries.filter((e) => e.kind === 'NPC feature' && e.pack.name === name);
	it('gives every feature an owner and a role or template', () => {
		expect(features.length).toBeGreaterThan(0);
		for (const f of features) expect(f.owner).not.toBe('');
	});
	it('renders weapons without raw objects', () => {
		for (const e of index.entries) expect(index.render(e, 2)).not.toContain('[object');
	});
});

describe('index', () => {
	const feature = {
		id: 'npcf_a',
		name: 'Static',
		origin: 'npcc_a',
		type: 'Weapon',
		weapon_type: 'Main Rifle',
		effect: 'The target is <b>JAMMED</b> for {1/2/3} turns.',
		tags: [{ id: 'tg_reliable', val: [1, 2, 3] }],
		damage: [{ type: 'Heat', val: [4, 6, 8] }]
	};
	const files = { 'npcc_a.json': [{ id: 'npcc_a', name: 'Witch', role: 'controller' }, feature] };
	const index = buildIndex([pack('p', '1.9.0', files), pack('p', '1.10.0', files)]);
	const hits = search(index.entries, parseQuery('jam "main rifle"'));

	it('finds text across markup and marks old versions', () => {
		expect(hits.map((h) => [h.name, h.owner, h.role, h.latest])).toEqual([
			['Static', 'Witch', 'controller', false],
			['Static', 'Witch', 'controller', true]
		]);
		expect(search(hits, parseQuery('jam -turns'))).toEqual([]);
	});
	it('resolves tiers and tag values', () => {
		expect(toPlain(index.render(hits[0]))).toContain('Reliable 1/2/3');
		const two = toPlain(index.render(hits[0], 2));
		expect(two).toContain('Damage: 6 Heat');
		expect(two).toContain('for 2 turns');
		expect(two).toContain('Reliable 2');
	});
});

describe('load', () => {
	it('reads packs inside a zip and keeps one copy of each', () => {
		const lcp = zip({ 'lcp_manifest.json': { name: 'p', version: '1' } });
		const into: Loaded = { packs: [], errors: [] };
		readArchive('all.zip', zip({ 'a.lcp': lcp, 'b.lcp': lcp }), 0, into);
		expect(into.errors).toEqual([]);
		expect(merge([], into.packs).map((p) => p.key)).toEqual(['p@1']);
	});
});
