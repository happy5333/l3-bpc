import { createHash } from 'node:crypto';
import { ERROR_CODES } from '../utils/errors.js';

// 账号维度的登录失败节流：按 IP 的限流挡不住「多 IP 打同一账号」的密码喷洒。
// 计数键为邮箱摘要，与账号是否存在无关，因此 429 不会变成账号枚举信标。
export function createLoginThrottle({
  maxFailures = 10,
  windowMs = 15 * 60 * 1000,
  now = Date.now,
} = {}) {
  const buckets = new Map();

  const sweeper = setInterval(() => {
    const current = now();
    for (const [key, bucket] of buckets) {
      if (current - bucket.firstAt >= windowMs) buckets.delete(key);
    }
  }, windowMs);
  sweeper.unref?.();

  function bump(key) {
    const current = now();
    const bucket = buckets.get(key);

    if (!bucket || current - bucket.firstAt >= windowMs) {
      buckets.set(key, { count: 1, firstAt: current });
      return;
    }

    bucket.count += 1;
  }

  return function loginThrottle(req, res, next) {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';

    if (!email) {
      next();
      return;
    }

    const key = createHash('sha256').update(email.trim().toLowerCase()).digest('hex');

    if (buckets.has(key) && now() - buckets.get(key).firstAt >= windowMs) {
      buckets.delete(key);
    }

    const active = buckets.get(key);

    if (active && active.count >= maxFailures) {
      res.status(429).json({
        code: ERROR_CODES.TOO_MANY_REQUESTS,
        message: '请求过于频繁，请稍后再试',
        data: null,
      });
      return;
    }

    res.on('finish', () => {
      if (res.statusCode === 401) {
        bump(key);
        return;
      }

      // 登录成功即清零，避免正常用户被历史失败次数拖累
      if (res.statusCode === 200) {
        buckets.delete(key);
      }
    });

    next();
  };
}
