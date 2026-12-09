import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// mode "artifact": one self-contained HTML file that runs the in-browser preview backend.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'artifact' ? [react(), viteSingleFile()] : [react()],
  define: { __ARTIFACT__: JSON.stringify(mode === 'artifact') },
  build: { outDir: mode === 'artifact' ? 'dist-preview' : 'dist' },
  server: { proxy: { '/api': 'http://localhost:8787', '/uploads': 'http://localhost:8787' } },
}));
