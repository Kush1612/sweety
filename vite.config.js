import { loadEnv, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'PORT');
  const port = process.env.PORT ?? env.PORT ?? '3001';
  return {
    plugins: [react()],
    server: { proxy: { '/api': `http://localhost:${port}` } },
  };
});
