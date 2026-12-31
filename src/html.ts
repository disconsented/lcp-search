/**
 * Pack prose is HTML from third parties. This keeps a fixed set of tags, drops
 * every attribute, and balances what is left.
 */
const allowed = new Set([
	...['b', 'i', 'u', 's', 'em', 'strong', 'code', 'sub', 'sup', 'br'],
	...['p', 'ul', 'ol', 'li', 'h3', 'h4', 'table', 'tr', 'th', 'td']
]);

const named: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' ',
	rsquo: '’',
	lsquo: '‘',
	rdquo: '”',
	ldquo: '“',
	mdash: '—',
	ndash: '–',
	hellip: '…',
	times: '×',
	bull: '•'
};

export const decode = (text: string) =>
	text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
		if (e[0] !== '#') return named[e.toLowerCase()] ?? all;
		const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
		return code <= 0x10ffff ? String.fromCodePoint(code) : all;
	});

export const escape = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const tag = /(<\/?[a-z][^<>]*>)/i;

export function sanitize(input: string): string {
	const open: string[] = [];
	let out = '';
	for (const [index, part] of input.split(new RegExp(tag, 'gi')).entries()) {
		if (index % 2 === 0) {
			out += escape(decode(part));
			continue;
		}
		const name = /^<\/?([a-z0-9]+)/i.exec(part)![1].toLowerCase();
		if (!allowed.has(name)) continue;
		if (name === 'br') out += '<br>';
		else if (part[1] !== '/') {
			open.push(name);
			out += `<${name}>`;
		} else if (open.includes(name)) {
			let last: string;
			do {
				last = open.pop()!;
				out += `</${last}>`;
			} while (last !== name);
		}
	}
	while (open.length) out += `</${open.pop()}>`;
	return out;
}

/** Readable plain text from sanitized HTML. */
export function toPlain(html: string): string {
	return decode(
		html
			.replace(/<li>/g, '\n• ')
			.replace(/<br>|<\/(p|h3|h4|ul|ol|table|tr)>|<(ul|ol)>/g, '\n')
			.replace(/<\/t[dh]>/g, ' ')
			.replace(/<[^>]*>/g, '')
	)
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{2,}/g, '\n')
		.trim();
}

/** Wraps each match in `<mark>`, in text only. */
export function highlight(html: string, words: string[]): string {
	if (!words.length) return html;
	const pattern = new RegExp(
		`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]")).join('|')})`,
		'gi'
	);
	return html
		.split(/(<[^>]*>)/)
		.map((part, i) =>
			i % 2
				? part
				: decode(part)
						.split(pattern)
						.map((s, j) => (j % 2 ? `<mark>${escape(s)}</mark>` : escape(s)))
						.join('')
		)
		.join('');
}
