import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  define: { __EDUCITY_VERCEL_ENV__: JSON.stringify(process.env.VERCEL_ENV ?? '') },
  plugins: [react(), tailwindcss(), {
    name: 'educity-gameplay-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(mode, server.config.root, [
        'FIREBASE_', 'FIRESTORE_EMULATOR_HOST', 'GOOGLE_APPLICATION_CREDENTIALS', 'VITE_FIREBASE_PROJECT_ID', 'CRON_SECRET',
      ]);
      for (const [key, value] of Object.entries(env)) process.env[key] ??= value;
      server.middlewares.use('/api/gameplay', (req, res) => {
        void import('./api/gameplay').then(({ default: handler }) => handler(req, res)).catch((error) => {
          console.error('Cannot load gameplay API:', error);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'Không thể khởi động máy chủ gameplay.' }));
        });
      });
    },
  }],
  build: {
    // Tách chunk Firebase riêng để tối ưu cache trình duyệt
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/firestore'],
        },
      },
    },
  },
}));
