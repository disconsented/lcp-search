<script lang="ts">
	import { asHtml, copy } from './copy';
	import { highlight } from './html';
	import { packName, what, type Entry, type Index, type Tier } from './records';
	import { snippet } from './search';

	interface Props {
		entry: Entry;
		index: Index;
		tier: Tier;
		words: string[];
		listed: boolean;
		grid: boolean;
		onlist: () => void;
	}
	let { entry, index, tier, words, listed, grid, onlist }: Props = $props();

	let open = $state(false);
	let status = $state('Copy');

	const accents: Record<string, string> = {
		'NPC feature': 'border-l-primary-500',
		'NPC class': 'border-l-error-500',
		'NPC template': 'border-l-tertiary-500',
		Status: 'border-l-warning-500',
		Tag: 'border-l-warning-500'
	};

	async function copyOne() {
		try {
			await copy(asHtml(index, [entry], tier));
			status = 'Copied';
		} catch {
			status = 'Copy failed';
		}
		setTimeout(() => (status = 'Copy'), 1500);
	}
</script>

<article
	class="clipped flex flex-col border-l-4 bg-surface-900 {open ? 'col-span-full' : ''} {accents[
		entry.kind
	] ?? 'border-l-secondary-500'}"
>
	<header class="flex flex-wrap items-start gap-3 px-5 pt-4">
		<button
			class="min-w-32 flex-1 cursor-pointer text-left {grid && !open ? 'basis-full' : ''}"
			onclick={() => (open = !open)}
		>
			<h2 class="text-lg leading-snug font-bold tracking-wide uppercase">
				<!-- eslint-disable-next-line svelte/no-at-html-tags -- escaped by highlight -->
				{@html highlight(entry.name.replace(/&/g, '&amp;').replace(/</g, '&lt;'), words)}
			</h2>
			<p class="mt-1 text-sm text-secondary-300">{what(entry)}</p>
			<p class="text-xs text-surface-300">{packName(entry)}</p>
		</button>
		<div class="flex gap-1 {grid && !open ? '' : 'ml-auto'}">
			<button
				class="btn btn-sm {listed ? 'preset-filled-secondary-500' : 'preset-tonal-surface'}"
				onclick={onlist}
			>
				{listed ? '✓ Listed' : '+ List'}
			</button>
			<button class="btn preset-filled-primary-500 btn-sm" onclick={copyOne}>{status}</button>
		</div>
	</header>
	<button
		class="block w-full cursor-pointer px-5 pt-3 pb-5 text-left"
		onclick={() => (open = !open)}
	>
		{#if !open}
			<p
				class="text-[0.95rem] leading-7 whitespace-pre-line text-surface-50 {grid
					? 'line-clamp-6'
					: ''}"
			>
				<!-- eslint-disable-next-line svelte/no-at-html-tags -- escaped by highlight -->
				{@html highlight(
					snippet(entry.text, words).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
					words
				)}
			</p>
		{/if}
	</button>
	{#if open}
		<div class="prose border-t border-surface-700 px-5 py-4 text-surface-50">
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitized in records.ts -->
			{@html highlight(index.render(entry, tier), words)}
		</div>
	{/if}
</article>
