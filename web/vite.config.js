import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'GATEGO_');
  const api = env.GATEGO_API_PROXY || 'http://127.0.0.1:5000';
  const proxy = { '/api': api, '/uploads': api };
  return { plugins: [react()], server: { proxy }, preview: { proxy } };
});
