import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// В разработке запросы /api уходят на FastAPI (uvicorn на порту 8000).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8000' },
  },
  build: { chunkSizeWarningLimit: 800 },
  test: {
    environment: 'node',
  },
});
