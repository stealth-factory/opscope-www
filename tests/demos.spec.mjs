import { test, expect } from 'playwright/test';

test.beforeEach(async ({ page }) => {
	// No third-party requests or font downloads. Freeze time and seed the demo data.
	await page.route('https://**', route => route.abort());
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.clock.setFixedTime(new Date('2026-12-16T09:42:43Z'));
	await page.addInitScript(() => {
		let seed = 42;
		Math.random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32;
	});
});

const open = async (page, name) => {
	await page.getByRole('button', { name: 'Preview ' + name, exact: true }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	return dialog;
};

test('desktop latency chart and host focus', async ({ page }) => {
	await page.goto('/#widgets');
	const dialog = await open(page, 'latency');
	await expect(dialog).toHaveScreenshot('latency.png');
	await page.keyboard.press('ArrowDown');
	await expect(dialog).toContainText('▸studio.ts');
	await dialog.getByText('All hosts').click();
	await expect(dialog).not.toContainText('▸studio.ts');
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Preview latency' })).toBeFocused();
});

test('mobile light theme and live traffic sorting', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/?theme=github-light#dashboard');
	const dialog = await open(page, 'netwatch');
	await dialog.getByText('2 Live').click();
	await expect(dialog).toContainText('sorted by live');
	await expect(dialog).toContainText('UP');
	await page.mouse.move(0, 0);
	await expect(dialog).toHaveScreenshot('netwatch-mobile.png');
	await page.keyboard.press('1');
	await expect(dialog).toContainText('sorted by total');
});

test('navigate filtered previews without taking over the shell', async ({ page }) => {
	await page.goto('/#widgets');
	await page.locator('#q').fill('github');
	const dialog = await open(page, 'github');
	await dialog.getByText('Next widget').click();
	await expect(dialog).toHaveAccessibleName('github-actions');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('d');
	await expect(dialog).toContainText('WORKFLOW');
	await expect(dialog).toContainText('acme/api');
	await page.keyboard.press('q');
	await expect(page.locator('#q')).toHaveValue('github');
	await expect(page.locator('.shell')).not.toHaveClass(/running/);
});

test('selection, details and incremental updates', async ({ page }) => {
	await page.goto('/');
	const dialog = await open(page, 'vercel-deployments');
	const first = dialog.locator('.terminal-row').first();
	const header = await first.locator('span').first().elementHandle();
	await dialog.getByText('↓ Next').click();
	await expect(dialog).toContainText('2 of 200');
	await dialog.getByText('Details [d]').click();
	await expect(dialog).toContainText('── DEPLOYMENT ');
	await expect(dialog).not.toContainText('▸');
	expect(await header.evaluate(el => el.isConnected)).toBe(true);
	await dialog.getByText('Details [d]').click();
	await expect(dialog).toContainText('▸');
	await dialog.getByText('Next widget').click();
	await expect(dialog).toHaveAccessibleName('github-actions');
	await dialog.getByText('Prev widget').click();
	await expect(dialog).toContainText('1 of 200');
});

test('months crosses the year boundary and resets', async ({ page }) => {
	await page.goto('/#widgets');
	const dialog = await open(page, 'months');
	const month = dialog.locator('.c-acc').filter({ hasText: /[A-Z]+ 20\d\d/ }).first();
	await expect(month).toContainText('DECEMBER 2026');
	await page.keyboard.press('ArrowRight');
	await expect(month).toContainText('JANUARY 2027');
	await dialog.getByText('Today', { exact: true }).click();
	await expect(month).toContainText('DECEMBER 2026');
});

test('reduced motion, manual play and pause', async ({ page }) => {
	await page.goto('/#widgets');
	const dialog = await open(page, 'matrix');
	const screen = dialog.locator('pre');
	await expect(dialog.getByText('Play [p]')).toBeVisible();
	const initial = await screen.textContent();
	await page.keyboard.press('p');
	await expect.poll(() => screen.textContent()).not.toBe(initial);
	await page.keyboard.press('p');
	const paused = await screen.textContent();
	await page.waitForTimeout(250);
	expect(await screen.textContent()).toBe(paused);
});

test('every preview renders and wraps around', async ({ page }) => {
	const errors = [];
	page.on('pageerror', e => errors.push(e.message));
	await page.goto('/#widgets');
	const names = await page.locator('#widgets [data-preview]').evaluateAll(nodes => nodes.map(n => n.dataset.preview));
	const dialog = await open(page, names[0]);
	for (const name of names) {
		await expect(dialog).toHaveAccessibleName(name);
		await expect(dialog.locator('.terminal-row').first()).toBeVisible();
		await dialog.getByText('Next widget').click();
	}
	await expect(dialog).toHaveAccessibleName(names[0]);
	expect(errors).toEqual([]);
});

test('dashboard pane fits a narrow desktop grid and redraws on resize', async ({ page }) => {
	await page.goto('/#dashboard');
	const pane = page.locator('#dashboard [data-name="netwatch"]');
	await expect(pane).toContainText('PROCESS WATCH');
	await expect(pane).toHaveScreenshot('netwatch-pane.png');
	const header = pane.locator('.terminal-row').first();
	const width = (await header.textContent()).length;
	await page.setViewportSize({ width: 580, height: 860 });
	await pane.scrollIntoViewIfNeeded();
	await expect.poll(async () => (await header.textContent()).length).toBeGreaterThan(width);
	await expect(pane).toContainText('PID');
});

test('shell demo accepts calendar keys and quits', async ({ page }) => {
	await page.goto('/');
	const term = page.locator('.term.ready');
	await term.click();
	await page.keyboard.type('opscope months');
	await page.keyboard.press('Enter');
	await expect(page.locator('.shell')).toHaveClass(/running/);
	await expect(term).toContainText('DECEMBER');
	await page.keyboard.press('ArrowRight');
	await expect(term).not.toContainText('DECEMBER');
	await page.keyboard.press('q');
	await expect(page.locator('.shell')).not.toHaveClass(/running/);
});

test('factory previews respond to keyboard shortcuts', async ({ page }) => {
	await page.goto('/');
	const dialog = await open(page, 'clocks');
	await page.keyboard.press('b');
	await expect(dialog).toContainText('BREAK');
	await page.keyboard.press('r');
	await expect(dialog).toContainText('00:25:00');
	await dialog.getByText('Next widget').click();
	await page.keyboard.press('i');
	await expect(dialog).not.toContainText('IDLE');
	await page.keyboard.press('e');
	await expect(dialog).toContainText('Blocked agents need permission.');
	await dialog.getByText('Next widget').click();
	await page.keyboard.press('s');
	await expect(dialog).toContainText('oldest first');
	await page.keyboard.press('d');
	await expect(dialog).toContainText('#312');
	await dialog.getByText('Next widget').click();
	await page.keyboard.press('ArrowRight');
	await expect(dialog).not.toContainText('premium reqs');
	await page.keyboard.press('a');
	await expect(dialog).toContainText('premium reqs');
});
