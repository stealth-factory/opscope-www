import type { Line } from './tui';

/** Keep one span per terminal row. Unchanged rows need no parsing or DOM writes. */
export function createPainter(target: HTMLElement) {
	const rows: { node: HTMLSpanElement; line: Line }[] = [];
	let width = -1;
	return (lines: Line[], cols: number, limit: number) => {
		const count = Math.min(limit, lines.length);
		while (rows.length > count) rows.pop()!.node.remove();
		for (let i = 0; i < count; i++) {
			const line = lines[i];
			let row = rows[i];
			if (!row) {
				row = { node: document.createElement('span'), line };
				row.node.className = 'terminal-row';
				rows.push(row);
				target.append(row.node);
			} else {
				const old = row.line;
				if (width === cols && old.length === line.length &&
					line.every(([text, colour], j) => text === old[j][0] && colour === old[j][1])) continue;
				row.line = line;
			}
			let left = cols;
			let used = 0;
			for (const [text, colour = 'fg'] of line) {
				if (!left) break;
				const chars = [...text].slice(0, left);
				if (!chars.length) continue;
				left -= chars.length;
				let span = row.node.children[used++] as HTMLSpanElement;
				if (!span) {
					span = document.createElement('span');
					row.node.append(span);
				}
				const value = chars.join('');
				if (span.className !== 'c-' + colour) span.className = 'c-' + colour;
				if (span.textContent !== value) span.textContent = value;
			}
			while (row.node.childElementCount > used) row.node.lastElementChild!.remove();
		}
		width = cols;
	};
}
