import { createHash } from 'node:crypto';

// 同一邮箱的申请冷却：键为邮箱摘要，与账号是否存在无关，内存中不留明文邮箱。
// 冷却命中直接返回统一成功结果，不查库、不发信、不写审计，因此不构成枚举信标。
export function createResetCooldown({ cooldownSeconds = 60, now = Date.now } = {}) {
  const cooldownMs = cooldownSeconds * 1000;
  const buckets = new Map();

  const sweeper = setInterval(() => {
    const current = now();
    for (const [key, acceptedAt] of buckets) {
      if (current - acceptedAt >= cooldownMs) buckets.delete(key);
    }
  }, cooldownMs);
  sweeper.unref?.();

  return function resetCooldown(req, res, next) {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';

    if (!email) {
      next();
      return;
    }

    const key = createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
    const current = now();
    const acceptedAt = buckets.get(key);

    if (acceptedAt !== undefined && current - acceptedAt < cooldownMs) {
      res.set('Cache-Control', 'no-store');
      res.json({ code: 0, message: 'ok', data: { accepted: true } });
      return;
    }

    buckets.set(key, current);
    next();
  };
}
