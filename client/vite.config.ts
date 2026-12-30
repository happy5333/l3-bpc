import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 5173,
    strictPort: false,
    // WSL 跨文件系统（/mnt/c）下 inotify 无法感知 Windows 侧改动，强制轮询
    watch: {
      usePolling: true,
      interval: 300,
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        // 保留浏览器原始 Host，后端来源校验按同源放行（局域网 IP 访问时不再 403）
        changeOrigin: false,
      },
    },
  },
  build: {
    sourcemap: false,
  },
});
