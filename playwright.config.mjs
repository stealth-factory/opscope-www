import { defineConfig } from 'playwright/test';

export default defineConfig({
	testDir: './tests',
	webServer: {
		command: 'astro preview --ignore-lock --port 4397',
		url: 'http://localhost:4397',
	},
	use: {
		baseURL: 'http://localhost:4397',
		timezoneId: 'UTC',
		viewport: { width: 1440, height: 960 },
	},
});
