import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const api = 'http://localhost:8787';
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': api, '/hooks': api, '/mcp': api, '/a2a': api } },
  build: { outDir: 'dist', sourcemap: false },
});
