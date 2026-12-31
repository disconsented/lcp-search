/** Finds every pack in a set of files, including packs inside zip files. */
import { unzipSync } from 'fflate';
import { unpackLcp } from './zip';
import type { Pack } from './records';

export interface Loaded {
	packs: Pack[];
	errors: string[];
}

export const isArchive = (name: string) => /\.(lcp|zip)$/i.test(name);

export function readArchive(name: string, data: Uint8Array, modified: number, into: Loaded) {
	try {
		const inner: string[] = [];
		let manifest = false;
		unzipSync(data, {
			filter: (f) => {
				if (isArchive(f.name)) inner.push(f.name);
				if (f.name.split('/').pop() === 'lcp_manifest.json') manifest = true;
				return false;
			}
		});
		if (inner.length) {
			const entries = unzipSync(data, { filter: (f) => inner.includes(f.name) });
			for (const [path, bytes] of Object.entries(entries))
				readArchive(`${name}/${path}`, bytes, modified, into);
		}
		if (!manifest) {
			if (!inner.length) into.errors.push(`${name}: no lcp_manifest.json`);
			return;
		}
		const { files, errors } = unpackLcp(data);
		into.errors.push(...errors.map((e) => `${name}/${e.file}: ${e.error}`));
		const m = (files['lcp_manifest.json'] ?? {}) as { name?: string; version?: string };
		const packName = m.name ?? name;
		const version = String(m.version ?? '');
		into.packs.push({ key: `${packName}@${version}`, name: packName, version, modified, files });
	} catch (error) {
		into.errors.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
	}
}

/** One pack per key. The newest source file wins. */
export function merge(old: Pack[], added: Pack[]): Pack[] {
	const byKey = new Map(old.map((p) => [p.key, p]));
	for (const p of added) {
		const seen = byKey.get(p.key);
		if (!seen || p.modified >= seen.modified) byKey.set(p.key, p);
	}
	return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export async function loadFiles(files: File[]): Promise<Loaded> {
	const into: Loaded = { packs: [], errors: [] };
	for (const file of files.filter((f) => isArchive(f.name))) {
		const data = new Uint8Array(await file.arrayBuffer());
		readArchive(file.name, data, file.lastModified, into);
	}
	return into;
}

/** Files from a drop, with folders walked. */
export async function droppedFiles(transfer: DataTransfer): Promise<File[]> {
	// The entries must be taken before the first await.
	const roots = [...transfer.items].map((i) => i.webkitGetAsEntry()).filter((e) => e !== null);
	const files: File[] = [];
	async function walk(entry: FileSystemEntry) {
		if (entry.isFile) {
			if (isArchive(entry.name))
				files.push(
					await new Promise<File>((ok, fail) => (entry as FileSystemFileEntry).file(ok, fail))
				);
			return;
		}
		const reader = (entry as FileSystemDirectoryEntry).createReader();
		// One call returns at most 100 entries.
		for (;;) {
			const batch = await new Promise<FileSystemEntry[]>((ok, fail) =>
				reader.readEntries(ok, fail)
			);
			if (!batch.length) return;
			for (const child of batch) await walk(child);
		}
	}
	for (const root of roots) await walk(root);
	return files;
}
