import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // Built for GitHub Pages, where the site lives under the repo's name
  // (<user>.github.io/global-warming-visualization/). In dev it's at /.
  base: command === 'build' ? '/global-warming-visualization/' : '/',
  build: {
    rollupOptions: {
      // Just the piece. (The style guide, style.html, is still there in dev
      // but isn't published.)
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
      },
    },
  },
}))
