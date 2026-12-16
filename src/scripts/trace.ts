import { clamp, type Colour, type Line } from './tui';

// Braille cells have two columns of four dots. The bottom pair is numbered 7,8.
const dots = [[1, 2, 4, 64], [8, 16, 32, 128]];

/** Plot normalised series, oldest to newest. Missing readings break the line. */
export function trace(width: number, height: number, series: { values: number[]; colour: Colour }[]): Line[] {
	const masks = new Uint8Array(width * height);
	const colours: Colour[] = [];
	for (const { values, colour } of series) {
		const tail = values.slice(-width * 2);
		let previous: number | undefined;
		for (let x = 0; x < width * 2; x++) {
			const v = tail[Math.round(x * (tail.length - 1) / (width * 2 - 1))];
			if (!Number.isFinite(v)) {
				previous = undefined;
				continue;
			}
			const y = Math.round((1 - clamp(v, 0, 1)) * (height * 4 - 1));
			const start: number = previous ?? y;
			for (let j = Math.min(start, y); j <= Math.max(start, y); j++) {
				const cell = (j >> 2) * width + (x >> 1);
				masks[cell] |= dots[x % 2][j % 4];
				colours[cell] = colour;
			}
			previous = y;
		}
	}
	// Group adjacent cells of one colour so wide plots need only a few spans per row.
	return Array.from({ length: height }, (_, row) => {
		const line: Line = [];
		for (let x = 0; x < width; x++) {
			const i = row * width + x;
			const char = masks[i] ? String.fromCharCode(0x2800 + masks[i]) : ' ';
			const last = line.at(-1);
			if (last && (!masks[i] || last[1] === colours[i])) last[0] += char;
			else line.push([char, colours[i]]);
		}
		return line;
	});
}
