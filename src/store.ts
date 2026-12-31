/** Keeps loaded packs in IndexedDB. */
import type { Pack } from './records';

const request = <T>(r: IDBRequest<T>) =>
	new Promise<T>((ok, fail) => {
		r.onsuccess = () => ok(r.result);
		r.onerror = () => fail(r.error);
	});

async function packs(mode: IDBTransactionMode) {
	const open = indexedDB.open('lcp-search', 1);
	open.onupgradeneeded = () => open.result.createObjectStore('packs', { keyPath: 'key' });
	const db = await request(open);
	return db.transaction('packs', mode).objectStore('packs');
}

export const readPacks = async () =>
	request((await packs('readonly')).getAll() as IDBRequest<Pack[]>);

export async function writePacks(all: Pack[]) {
	const store = await packs('readwrite');
	store.clear();
	for (const pack of all) store.put(pack);
	await new Promise((ok, fail) => {
		store.transaction.oncomplete = ok;
		store.transaction.onerror = () => fail(store.transaction.error);
	});
}
