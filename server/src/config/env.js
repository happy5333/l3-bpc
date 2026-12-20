import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DB_HOST: z.string().min(1, 'DB_HOST 不能为空'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string().min(1, 'DB_USER 不能为空'),
  DB_PASSWORD: z.string().min(1, 'DB_PASSWORD 不能为空'),
  DB_NAME: z.string().min(1, 'DB_NAME 不能为空'),
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  REGISTER_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  // 账号维度的失败节流，用于拦截「多 IP 打同一账号」的密码喷洒
  LOGIN_ACCOUNT_MAX_FAILURES: z.coerce.number().int().positive().default(10),
  LOGIN_ACCOUNT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(60),
  API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://127.0.0.1:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET 至少 32 个字符'),
  JWT_EXPIRES_IN: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(1),
  TOKEN_CLEANUP_INTERVAL_MINUTES: z.coerce.number().int().positive().default(60),
  PASSWORD_FORGOT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
  PASSWORD_FORGOT_WINDOW_MINUTES: z.coerce.number().int().positive().default(60),
  PASSWORD_RESET_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  PASSWORD_RESET_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  PASSWORD_RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  PASSWORD_RESET_EMAIL_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(60),
  FRONTEND_BASE_URL: z
    .string()
    .default('http://localhost:5173')
    .transform((value) => value.trim().replace(/\/+$/, '')),
  MAIL_PROVIDER: z.enum(['mock', 'smtp']).default('mock'),
  MAIL_MOCK_DIR: z.string().default('./var/mail-outbox'),
  MAIL_FROM: z.string().default('no-reply@bpc.local'),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
});

// 生产环境不允许静默依赖开发默认值：漏配 ALLOWED_ORIGINS 会退回 localhost 白名单，
// 漏配 TRUST_PROXY_HOPS 会让全部客户端共用一个限流桶
function checkProductionExplicit(value, ctx) {
  if (value.NODE_ENV !== 'production') return;

  if (!process.env.ALLOWED_ORIGINS?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ALLOWED_ORIGINS'],
      message: '生产环境必须显式配置 ALLOWED_ORIGINS',
    });
  } else if (value.ALLOWED_ORIGINS.includes('*')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ALLOWED_ORIGINS'],
      message: 'ALLOWED_ORIGINS 不允许使用通配符 *',
    });
  }

  if (!process.env.TRUST_PROXY_HOPS?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['TRUST_PROXY_HOPS'],
      message: '生产环境必须显式配置 TRUST_PROXY_HOPS，无反向代理时显式填 0',
    });
  }

  // 找回密码：生产环境不允许静默使用 mock 通道，且带令牌的链接必须走 https
  if (value.MAIL_PROVIDER !== 'smtp') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['MAIL_PROVIDER'],
      message: '生产环境 MAIL_PROVIDER 必须为 smtp',
    });
  }

  for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD']) {
    if (!process.env[key]?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `生产环境必须显式配置 ${key}`,
      });
    }
  }

  if (!process.env.FRONTEND_BASE_URL?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['FRONTEND_BASE_URL'],
      message: '生产环境必须显式配置 FRONTEND_BASE_URL',
    });
  } else if (!value.FRONTEND_BASE_URL.startsWith('https://')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['FRONTEND_BASE_URL'],
      message: '生产环境 FRONTEND_BASE_URL 必须使用 https',
    });
  }
}

const parsed = envSchema.superRefine(checkProductionExplicit).safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`环境变量校验失败：${details}`);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
