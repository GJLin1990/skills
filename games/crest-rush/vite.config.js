import fs from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Cavis 開場動畫：整段原樣插到 <body> 最前面（不經過任何壓縮或改寫）
const splash = () => ({
  name: 'cavis-splash',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html.replace('<body>', () => `<body>\n${fs.readFileSync(new URL('./src/splash.html', import.meta.url), 'utf8').trim()}`),
  },
});

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.bin'],
  plugins: [splash(), viteSingleFile({ removeViteModuleLoader: true })],
  build: { target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 6000, modulePreload: false },
  server: { hmr: false },
});
