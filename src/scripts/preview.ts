import { demos, type Demo } from './demos';
import { createPainter } from './paint';
import { FRAME_MS } from './tui';

export function startPreview() {
	const dialog = document.querySelector<HTMLDialogElement>('#preview')!;
	const screen = dialog.querySelector<HTMLElement>('.preview-screen')!;
	const title = dialog.querySelector<HTMLElement>('#preview-name')!;
	const actions = dialog.querySelector<HTMLElement>('[data-actions]')!;
	const pause = dialog.querySelector<HTMLButtonElement>('[data-pause]')!;
	const prev = dialog.querySelector<HTMLButtonElement>('[data-prev]')!;
	const next = dialog.querySelector<HTMLButtonElement>('[data-next]')!;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');
	const cell = document.createElement('span');
	cell.style.cssText = 'position:absolute;visibility:hidden;width:1ch';
	screen.append(cell);
	const paint = createPainter(screen);
	let demo: Demo;
	let names: string[];
	let index = 0;
	let paused = false;
	let timer = 0;
	let frames = 0;

	const draw = () => {
		if (!dialog.open) return;
		const style = getComputedStyle(screen);
		const cols = Math.max(40, Math.floor(screen.clientWidth / (cell.getBoundingClientRect().width || 8)));
		const rows = Math.max(6, Math.floor(screen.clientHeight / parseFloat(style.lineHeight)));
		// Allow vertical scrolling on small screens. Only show keys that work here, in the footer.
		const lines = demo.render(cols, rows).filter(line => line[0]?.[1] !== 'keys');
		paint(lines, cols, lines.length);
	};
	const sync = () => {
		clearInterval(timer);
		clearInterval(frames);
		pause.textContent = paused ? 'Play [p]' : 'Pause [p]';
		if (!dialog.open || document.hidden || paused) return;
		timer = window.setInterval(() => { demo.tick(); draw(); }, demo.every);
		if (demo.every > FRAME_MS) frames = window.setInterval(draw, FRAME_MS);
	};
	const act = (run: () => void) => {
		run();
		draw();
	};
	const show = (step: number) => {
		index = (index + step + names.length) % names.length;
		const name = names[index];
		demo = demos[name]();
		title.textContent = name;
		actions.replaceChildren();
		for (const action of demo.actions ?? []) {
			const button = document.createElement('button');
			button.type = 'button';
			button.textContent = action.label;
			button.onclick = () => act(action.run);
			actions.append(button);
		}
		prev.disabled = next.disabled = names.length < 2;
		if (!dialog.open) dialog.showModal();
		screen.scrollTo(0, 0);
		draw();
		sync();
	};

	document.querySelectorAll<HTMLButtonElement>('[data-preview]').forEach(button => {
		button.hidden = false;
		button.onclick = () => {
			// Navigate just the visible panes in this window, respecting the gallery filter.
			const group = button.closest('[data-window]')!;
			names = Array.from(group.querySelectorAll<HTMLElement>('.pane:not([hidden]) [data-preview]'), b => b.dataset.preview!);
			index = names.indexOf(button.dataset.preview!);
			paused = reduced.matches;
			show(0);
		};
	});
	prev.onclick = () => show(-1);
	next.onclick = () => show(1);
	pause.onclick = () => { paused = !paused; sync(); };
	dialog.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => dialog.close();
	dialog.addEventListener('keydown', e => {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		const action = demo.actions?.find(a => a.key === e.key);
		if (action) act(action.run);
		else if (e.key === 'q') dialog.close();
		else if (e.key === 'p') pause.click();
		else return;
		e.preventDefault();
	});
	dialog.addEventListener('close', sync);
	window.addEventListener('hashchange', () => dialog.close());
	reduced.addEventListener('change', () => { if (reduced.matches) { paused = true; sync(); } });
	document.addEventListener('visibilitychange', sync);
	new ResizeObserver(draw).observe(screen);
	return dialog;
}
