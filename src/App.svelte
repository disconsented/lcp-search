<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import Card from './Card.svelte';
	import { asHtml, copy } from './copy';
	import { droppedFiles, loadFiles, merge } from './load';
	import { buildIndex, type Entry, type Pack, type Tier } from './records';
	import { facetValue, parseQuery, passes, search, type Facet, type Filters } from './search';
	import { readPacks, writePacks } from './store';

	const page = 60;
	const example = 'jammed    "lock on"    -immune';

	let packs = $state.raw<Pack[]>([]);
	let errors = $state.raw<string[]>([]);
	let busy = $state(true);
	let dragging = $state(false);
	let input = $state('');
	let tier = $state<Tier>(0);
	let allVersions = $state(false);
	let shown = $state(page);
	let copied = $state(false);
	let grid = $state(localStorage.getItem('lcp-search-view') === 'grid');
	const width = $derived(grid ? 'max-w-[120rem]' : 'max-w-7xl');
	$effect(() => localStorage.setItem('lcp-search-view', grid ? 'grid' : 'list'));
	const chosen = {
		kinds: new SvelteSet<string>(),
		types: new SvelteSet<string>(),
		roles: new SvelteSet<string>(),
		packs: new SvelteSet<string>()
	};
	const list = new SvelteSet<string>();

	const index = $derived(buildIndex(packs));
	const query = $derived(parseQuery(input));
	const found = $derived(search(index.entries, query));
	const filters = $derived<Filters>({ ...chosen, allVersions });
	const results = $derived(found.filter((e) => passes(e, filters)));
	const listed = $derived(
		[...list].map((key) => index.entries.find((e) => e.key === key)).filter((e) => !!e)
	);

	const groups: [Facet, string][] = [
		['kinds', 'Kind'],
		['types', 'NPC feature type'],
		['roles', 'NPC role'],
		['packs', 'Pack']
	];

	/** Counts for each option, with the other filters applied. */
	function options(facet: Facet): [string, number][] {
		const counts: Record<string, number> = {};
		for (const value of chosen[facet]) counts[value] = 0;
		for (const e of found) {
			const value = facetValue[facet](e);
			if (value && passes(e, filters, facet)) counts[value] = (counts[value] ?? 0) + 1;
		}
		return Object.entries(counts).sort(([a], [b]) => a.localeCompare(b));
	}

	function toggle(set: SvelteSet<string>, value: string) {
		if (!set.delete(value)) set.add(value);
		shown = page;
	}

	async function add(files: File[]) {
		busy = true;
		try {
			const loaded = await loadFiles(files);
			packs = merge(packs, loaded.packs);
			errors = loaded.errors;
			if (!loaded.packs.length && !errors.length) errors = ['No .lcp or .zip file found.'];
			await writePacks(packs);
		} catch (error) {
			errors = [`Could not save the packs: ${error}`];
		}
		busy = false;
	}

	async function forget() {
		packs = [];
		errors = [];
		list.clear();
		for (const set of Object.values(chosen)) set.clear();
		await writePacks([]);
	}

	function pick(event: Event) {
		const target = event.currentTarget as HTMLInputElement;
		void add([...(target.files ?? [])]);
		target.value = '';
	}

	async function copyList(entries: Entry[]) {
		await copy(asHtml(index, entries, tier));
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}

	onMount(async () => {
		try {
			packs = await readPacks();
		} catch (error) {
			errors = [`This browser gives no storage, so packs are lost on reload. ${error}`];
		}
		busy = false;
	});
</script>

<svelte:window
	ondragover={(e) => {
		e.preventDefault();
		dragging = true;
	}}
	ondragleave={(e) => {
		if (!e.relatedTarget) dragging = false;
	}}
	ondrop={async (e) => {
		e.preventDefault();
		dragging = false;
		if (e.dataTransfer) await add(await droppedFiles(e.dataTransfer));
	}}
/>

<header class="sticky top-0 z-10 border-b-4 border-primary-500 bg-surface-900 px-6 py-3">
	<div class="mx-auto flex flex-wrap {width} items-center gap-4">
		<h1 class="text-lg font-extrabold tracking-[0.25em] uppercase">LCP Search</h1>
		<!-- svelte-ignore a11y_autofocus -->
		<input
			class="input min-w-64 flex-1"
			type="search"
			placeholder={example}
			aria-label="Search"
			autofocus
			bind:value={input}
			oninput={() => (shown = page)}
		/>
		<div class="flex items-center gap-1" role="group" aria-label="Tier">
			<span class="label mr-1">Tier</span>
			{#each ['All', '1', '2', '3'] as name, i (name)}
				<button
					class="btn btn-sm {tier === i ? 'preset-filled-primary-500' : 'preset-tonal-surface'}"
					aria-pressed={tier === i}
					onclick={() => (tier = i as Tier)}
				>
					{name}
				</button>
			{/each}
		</div>
		<a class="label hover:underline" href="https://github.com/disconsented/lcp-search">GitHub</a>
	</div>
</header>

<div class="mx-auto flex flex-col {width} gap-6 p-6 md:flex-row">
	<aside class="flex shrink-0 flex-col gap-5 md:w-64">
		<section class="flex flex-col gap-2">
			<label class="btn preset-filled-secondary-500 btn-sm">
				Add folder
				<input class="hidden" type="file" webkitdirectory onchange={pick} />
			</label>
			<label class="btn preset-tonal-surface btn-sm">
				Add files
				<input class="hidden" type="file" multiple accept=".lcp,.zip" onchange={pick} />
			</label>
			{#if packs.length}
				<button class="btn preset-tonal-error btn-sm" onclick={forget}>Forget all packs</button>
				<label class="flex items-center gap-2 text-sm">
					<input class="checkbox" type="checkbox" bind:checked={allVersions} />
					Include old pack versions
				</label>
			{/if}
		</section>

		{#if listed.length}
			<section class="clipped flex flex-col gap-1 bg-surface-900 p-3">
				<h2 class="label">Copy list ({listed.length})</h2>
				{#each listed as e (e.key)}
					<button
						class="cursor-pointer truncate text-left text-sm hover:line-through"
						title="Remove"
						onclick={() => list.delete(e.key)}
					>
						{e.name}
					</button>
				{/each}
				<button class="mt-2 btn preset-filled-primary-500 btn-sm" onclick={() => copyList(listed)}>
					{copied ? 'Copied' : 'Copy all'}
				</button>
				<button class="btn preset-tonal-surface btn-sm" onclick={() => list.clear()}>Clear</button>
			</section>
		{/if}

		{#each groups as [facet, title] (facet)}
			{const values = $derived(options(facet))}
			{#if values.length}
				<section>
					<h2 class="label mb-1">{title}</h2>
					<div class="flex flex-col">
						{#each values as [value, count] (value)}
							<button
								class="flex cursor-pointer justify-between gap-2 px-2 py-0.5 text-left text-sm {facet ===
								'roles'
									? 'capitalize'
									: ''}
								{chosen[facet].has(value) ? 'bg-primary-500' : 'hover:bg-surface-800'}"
								aria-pressed={chosen[facet].has(value)}
								onclick={() => toggle(chosen[facet], value)}
							>
								<span class="w-3 shrink-0 text-center font-bold" aria-hidden="true">
									{chosen[facet].has(value) ? '✕' : '+'}
								</span>
								<span class="flex-1">{value}</span><span class="text-surface-300">{count}</span>
							</button>
						{/each}
					</div>
				</section>
			{/if}
		{/each}
	</aside>

	<main class="flex min-w-0 flex-1 flex-col gap-3">
		{#if errors.length}
			<div class="border border-error-500 p-3 text-sm">
				{#each errors as error (error)}<p>{error}</p>{/each}
			</div>
		{/if}
		{#if busy}
			<p class="label">Loading…</p>
		{:else if !packs.length}
			<div class="clipped border-2 border-dashed border-surface-600 p-10 text-center">
				<p class="text-lg font-extrabold tracking-widest uppercase">Drop your LCP folder here</p>
				<p class="mt-2 text-sm text-surface-300">
					.lcp and .zip files, in any subfolder. They stay in this browser.
				</p>
			</div>
		{/if}
		<div class="flex items-center justify-between">
			<p class="label" role="status">{results.length} results</p>
			<div class="flex gap-1" role="group" aria-label="View">
				{#each [['☰ List', false], ['▦ Grid', true]] as const as [name, value] (name)}
					<button
						class="btn btn-sm {grid === value
							? 'preset-filled-primary-500'
							: 'preset-tonal-surface'}"
						aria-pressed={grid === value}
						onclick={() => (grid = value)}
					>
						{name}
					</button>
				{/each}
			</div>
		</div>
		<div
			class={grid
				? 'grid grid-cols-[repeat(auto-fill,minmax(24rem,1fr))] gap-5'
				: 'flex flex-col gap-4'}
		>
			{#each results.slice(0, shown) as entry (entry.key)}
				<Card
					{entry}
					{index}
					{tier}
					{grid}
					words={query.include}
					listed={list.has(entry.key)}
					onlist={() => toggle(list, entry.key)}
				/>
			{/each}
		</div>
		{#if results.length > shown}
			<button class="btn preset-tonal-surface" onclick={() => (shown += page)}>Show more</button>
		{/if}
	</main>
</div>

{#if dragging}
	<div
		class="pointer-events-none fixed inset-0 z-20 flex items-center justify-center border-4 border-dashed border-secondary-500 bg-surface-950/80"
	>
		<p class="text-2xl font-extrabold tracking-widest uppercase">Drop to add packs</p>
	</div>
{/if}
