import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/**
 * What a page may load (the other security headers are set in src/hooks.server.js). Only the app's own scripts run:
 * SvelteKit marks its inline ones with a fresh nonce on each page, as app.html's is.
 * @type {NonNullable<NonNullable<Parameters<typeof sveltekit>[0]>['csp']>}
 */
const csp = {
	mode: 'auto',
	directives: {
		'default-src': ['self'],
		'script-src': ['self'],
		// components set style="…" throughout, which a nonce can't allow
		'style-src': ['self', 'unsafe-inline', 'https://fonts.googleapis.com'],
		'font-src': ['self', 'https://fonts.gstatic.com'],
		// persona pictures and images in Markdown may be on any site
		'img-src': ['self', 'data:', 'blob:', 'https:', 'http:'],
		'connect-src': ['self'],
		'object-src': ['none'],
		'base-uri': ['self'],
		// (Google sign-in is a form that the server sends on to Google)
		'form-action': ['self', 'https://accounts.google.com'],
		'frame-ancestors': ['none']
	}
};

/** @type {import('@sveltejs/kit').Config} */
export default {
  preprocess: vitePreprocess(),
  compilerOptions: { experimental: { async: true } },
  kit: {
	adapter: adapter({ out: 'build' }),
	experimental: { remoteFunctions: true }
  },
  plugins: [
	tailwindcss(),
	sveltekit({
		adapter: adapter(),
		csp,
		compilerOptions: {
			experimental: {
				async: true
			}
		},
		experimental: {
			remoteFunctions: true
		}
	})
	]
};