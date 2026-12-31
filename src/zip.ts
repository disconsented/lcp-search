/** Reads `.lcp` files, which are zip archives of JSON files. */
import { strFromU8, unzipSync } from 'fflate';

/** File name to parsed JSON. */
export type PackFiles = Record<string, unknown>;

export function unpackLcp(data: Uint8Array) {
	const files: PackFiles = {};
	const errors: { file: string; error: string }[] = [];
	for (const [path, bytes] of Object.entries(unzipSync(data))) {
		// Comp/Con reads entries by bare name. Some tools zip a top-level folder.
		const name = path.split('/').pop()!;
		if (!name.endsWith('.json')) continue;
		try {
			// Some packs are saved with a byte order mark.
			files[name] = JSON.parse(strFromU8(bytes).replace(/^\uFEFF/, ''));
		} catch (error) {
			errors.push({ file: name, error: (error as Error).message });
		}
	}
	return { files, errors };
}
