import { defineConfig } from 'vite';
// Relative Pfade, damit der Build in jedem Unterordner laeuft (z. B. GitHub Pages).
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
