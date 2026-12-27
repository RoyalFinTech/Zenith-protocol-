import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  root: '.',
  server: { port: 5173 },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        notifications: resolve(__dirname, 'notifications.html'),
        contactAdmin: resolve(__dirname, 'contact-admin.html'),
        telegramApp: resolve(__dirname, 'telegram-app.html')
      }
    }
  }
});
