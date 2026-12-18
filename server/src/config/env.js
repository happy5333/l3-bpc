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
