// Compare the original whole-frame HTML renderer to the current painter on identical frames.
import { dev } from 'astro';
import { chromium } from 'playwright';

const server = await dev({ vite: { server: { watch: null } }, logLevel: 'error', server: { port: 4398 }, devToolbar: { enabled: false } });
const browser = await chromium.launch();
try {
	const page = await browser.newPage({ reducedMotion: 'reduce' });
	await page.route('https://**', route => route.abort());
	await page.goto(`http://localhost:${server.address.port}/`);
	const results = await page.evaluate(async () => {
		const { createPainter } = await import('/src/scripts/paint.ts');
		const { demos } = await import('/src/scripts/demos.ts');
		const cols = 64, rows = 22;
		const target = document.createElement('pre');
		target.className = 'demo';
		document.body.append(target);
		// Baseline from db13b8a (src/scripts/tui.ts and run-demos.ts).
		const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
		const full = lines => {
			target.innerHTML = lines.slice(0, rows).map(line => {
				let left = cols, html = '';
				for (const [text, c = 'fg'] of line) {
					if (left <= 0) break;
					const chars = [...text];
					const t = chars.slice(0, left).join('');
					left -= Math.min(chars.length, left);
					if (t) html += `<span class="c-${c}">${esc(t)}</span>`;
				}
				return html;
			}).join('\n');
		};
		let seed = 42, now = Date.UTC(2026, 10, 4);
		Math.random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32;
		Date.now = () => now;
		const results = [];
		for (const name of ['github-actions', 'latency', 'matrix']) {
			const demo = demos[name]();
			const frames = Array.from({ length: 90 }, (_, i) => {
				if (i && i % Math.ceil(demo.every / 120) === 0) demo.tick();
				now += Math.min(120, demo.every);
				return demo.render(cols, rows);
			});
			// Verify clipping and row removal before timing these two implementations.
			target.replaceChildren();
			const patch = createPainter(target);
			for (const sample of [frames[0], frames[1].slice(0, 3), frames.at(-1)]) {
				patch(sample, cols, rows);
				const expected = sample.slice(0, rows).map(line =>
					[...line.map(([s]) => s).join('')].slice(0, cols).join('')).join('\n');
				const text = Array.from(target.children, row => row.textContent).join('\n');
				if (text !== expected) throw new Error('Frame mismatch for ' + name);
			}
			const measure = incremental => {
				target.replaceChildren();
				const draw = incremental ? createPainter(target) : full;
				draw(frames[0], cols, rows);
				const start = performance.now();
				for (const frame of frames) {
					draw(frame, cols, rows);
					void target.offsetHeight; // include synchronous layout
				}
				return performance.now() - start;
			};
			const old = [], next = [];
			for (let i = 0; i < 7; i++) {
				for (const mode of [i % 2, 1 - i % 2]) (mode ? next : old).push(measure(mode));
			}
			const median = a => +a.sort((x, y) => x - y)[3].toFixed(1);
			results.push({ name, fullMs: median(old), incrementalMs: median(next) });
		}
		return results;
	});
	console.table(results);
} finally {
	await browser.close();
	await server.stop();
}
