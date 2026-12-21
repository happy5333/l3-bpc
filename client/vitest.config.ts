import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.spec.ts'],
    setupFiles: ['./tests/setup.ts'],
    restoreMocks: true,
    clearMocks: true,
    // element-plus 的 form-item 使用 `import AsyncValidator from 'async-validator'`。
    // vitest 默认 externalize node_modules 依赖交给 Node 原生 ESM 加载，
    // 而 async-validator 无 exports 字段，Node 按 main(CJS) 加载，
    // default import 拿到整个 module.exports 对象而非构造函数。
    // 内联 element-plus 使其内部 import 走 Vite 解析，el-form 校验才能在测试环境可用。
    server: {
      deps: {
        inline: ['element-plus'],
      },
    },
  },
});
