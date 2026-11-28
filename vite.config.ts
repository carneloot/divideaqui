import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
	plugins: [tailwindcss()],
	resolve: {
		alias: {
			'@': path.resolve(__dirname, './src'),
			buffer: 'buffer',
		},
	},
	define: {
		global: 'globalThis',
	},
	optimizeDeps: {
		esbuildOptions: {
			define: {
				global: 'globalThis',
			},
		},
	},
})
