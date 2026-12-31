import { escape, toPlain } from './html';
import { subtitle, type Entry, type Index, type Tier } from './records';

export function asHtml(index: Index, entries: Entry[], tier: Tier): string {
	return entries
		.map(
			(e) =>
				`<h3>${escape(e.name)}</h3><p><i>${escape(subtitle(e))}</i></p>${index.render(e, tier)}`
		)
		.join('<br>');
}

/** Puts formatted and plain text on the clipboard. */
export async function copy(html: string) {
	const text = toPlain(html);
	try {
		await navigator.clipboard.write([
			new ClipboardItem({
				'text/html': new Blob([html], { type: 'text/html' }),
				'text/plain': new Blob([text], { type: 'text/plain' })
			})
		]);
	} catch {
		await navigator.clipboard.writeText(text);
	}
}
