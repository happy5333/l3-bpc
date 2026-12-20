import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { validate } from '../middlewares/validate.js';
import { registerSchema, loginSchema, forgotPasswordSchema, verifyResetTokenSchema, resetPasswordSchema } from '../schemas/auth.schema.js';
import * as authController from '../controllers/auth.controller.js';
import * as passwordResetController from '../controllers/password-reset.controller.js';
import { authenticate } from '../container.js';
import { createLoginThrottle } from '../middlewares/login-throttle.js';
import { createResetCooldown } from '../middlewares/reset-cooldown.js';
import { ERROR_CODES } from '../utils/errors.js';

const router = Router();

function createLimiter({ windowMs, max }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({
        code: ERROR_CODES.TOO_MANY_REQUESTS,
        message: '请求过于频繁，请稍后再试',
        data: null,
      }),
  });
}

const registerLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: env.REGISTER_RATE_LIMIT_MAX,
});

const loginLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: env.LOGIN_RATE_LIMIT_MAX,
});

const refreshLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: env.REFRESH_RATE_LIMIT_MAX,
});

const logoutLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: env.REFRESH_RATE_LIMIT_MAX,
});

const forgotLimiter = createLimiter({
  windowMs: env.PASSWORD_FORGOT_WINDOW_MINUTES * 60 * 1000,
  max: env.PASSWORD_FORGOT_RATE_LIMIT_MAX,
});

const passwordResetLimiter = createLimiter({
  windowMs: env.PASSWORD_RESET_WINDOW_MINUTES * 60 * 1000,
  max: env.PASSWORD_RESET_RATE_LIMIT_MAX,
});

// 邮箱维度冷却，挂在入参校验之后：此时邮箱已归一化（trim + 小写）
const resetCooldown = createResetCooldown({
  cooldownSeconds: env.PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS,
});

// 账号维度节流，挂在 IP 限流与入参校验之后：此时邮箱已归一化（trim + 小写）
const loginThrottle = createLoginThrottle({
  maxFailures: env.LOGIN_ACCOUNT_MAX_FAILURES,
  windowMs: env.LOGIN_ACCOUNT_WINDOW_MINUTES * 60 * 1000,
});

router.post('/register', registerLimiter, validate(registerSchema), authController.register);
router.post(
  '/login',
  loginLimiter,
  validate(loginSchema),
  loginThrottle,
  authController.login,
);
router.post('/refresh', refreshLimiter, authController.refresh);
router.get('/me', authenticate, authController.me);
router.post('/logout', logoutLimiter, authController.logout);

// 找回密码：令牌走请求体，不进入 URL 与访问日志
router.post(
  '/password/forgot',
  forgotLimiter,
  validate(forgotPasswordSchema),
  resetCooldown,
  passwordResetController.forgot,
);
router.post(
  '/password/verify',
  passwordResetLimiter,
  validate(verifyResetTokenSchema),
  passwordResetController.verify,
);
router.post(
  '/password/reset',
  passwordResetLimiter,
  validate(resetPasswordSchema),
  passwordResetController.reset,
);

export default router;
