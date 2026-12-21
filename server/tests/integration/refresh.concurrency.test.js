import test from 'node:test';
import assert from 'node:assert/strict';

// 由 npm run test:db 执行（加载 .env 并连接真实 MySQL）
test(
  '真实 MySQL：并发刷新仅一个成功，胜出的新 token 也会被重用检测吊销',
  { timeout: 30_000 },
  async () => {
    const { authService } = await import('../../src/container.js');
    const { pool } = await import('../../src/db/pool.js');
    const email = `concurrency${Date.now()}@example.test`;
    const password = 'abc12345';

    try {
      await authService.register({ email, password });
      const login = await authService.login({ email, password });

      const results = await Promise.allSettled([
        authService.refresh({ refreshToken: login.refreshToken }),
        authService.refresh({ refreshToken: login.refreshToken }),
      ]);

      const fulfilled = results.filter((result) => result.status === 'fulfilled');
      const rejected = results.filter((result) => result.status === 'rejected');

      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);
      assert.equal(rejected[0].reason.code, 1006);

      await assert.rejects(
        () => authService.refresh({ refreshToken: fulfilled[0].value.refreshToken }),
        (error) => error.code === 1006,
      );
    } finally {
      await pool.execute('DELETE FROM users WHERE email = ?', [email]);
      await pool.end();
    }
  },
);
