import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';

/** Builds into one HTML file that also opens from disk. */
export default defineConfig({
	plugins: [tailwindcss(), svelte(), viteSingleFile()],
	test: { include: ['src/**/*.spec.ts'], expect: { requireAssertions: true } }
});
