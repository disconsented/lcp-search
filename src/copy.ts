import { escape, toPlain } from './html';
import { subtitle, type Entry, type Index, type Tier } from './records';

export function asHtml(index: Index, entries: Entry[], tier: Tier): string {
	return entries
		.map(
			(e) =>
				`<h3>${escape(e.name)}</h3><p><i>${escape(subtitle(e))}</i></p>${index.render(e, tier)}`
		)
		.join('<hr>');
}

/** Puts formatted and plain text on the clipboard. */
export async function copy(html: string) {
	// Sanitized prose has no <hr>, so each one is a boundary between entries.
	const text = html.split('<hr>').map(toPlain).join('\n\n---\n\n');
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
