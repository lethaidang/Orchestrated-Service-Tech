import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const fromFrontend = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Build bốn trang React vào frontend/public/app. Fastify đã phục vụ sẵn frontend/public tại /public/.
// Tên file đầu vào cố định vì các file HTML tham chiếu trực tiếp; chunk dùng chung có hash để đổi bản là tải lại.
export default defineConfig({
  root: fromFrontend('.'),
  base: '/public/app/',
  publicDir: false,
  plugins: [react()],
  build: {
    outDir: fromFrontend('public/app'),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        inbox: fromFrontend('src/pages/inbox.tsx'),
        workspace: fromFrontend('src/pages/workspace.tsx'),
        platform: fromFrontend('src/pages/platform.tsx'),
        invite: fromFrontend('src/pages/invite.tsx'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
