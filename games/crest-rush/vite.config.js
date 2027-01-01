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

// 網站版（--mode web）：每張地圖自己的模型、歌、加載照片各自成一個檔案，要玩才下載（src/packs.js）；其他照樣包在 index.html 裡
const APART = /assets\/((huadong|egypt|ruins|snow|city|forest)\.bin|music\/(?!title)\w+\.mp3|load\/[\w-]+\.jpg)$/;
const apart = () => ({
  name: 'maps-apart',
  enforce: 'post',
  config(c) {
    c.build.assetsInlineLimit = (file) => !APART.test(file.split('?')[0]);
    c.build.assetsDir = 'maps';
    c.build.rolldownOptions = { output: { entryFileNames: '[name]-[hash].js' } }; // 程式最後會包進 index.html，檔案路徑要從那裡算起
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  assetsInclude: ['**/*.bin'],
  plugins: [splash(), viteSingleFile({ removeViteModuleLoader: true }), ...(mode === 'web' ? [apart()] : [])],
  build: { target: 'es2022', outDir: mode === 'web' ? 'dist/web' : 'dist/one', emptyOutDir: true, assetsInlineLimit: 1e8, chunkSizeWarningLimit: 6000, modulePreload: false },
  server: { hmr: false },
}));
