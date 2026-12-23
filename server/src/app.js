import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { ERROR_CODES } from './utils/errors.js';
import authRoutes from './routes/auth.routes.js';
import systemRoutes from './routes/system.routes.js';
import masterRoutes from './routes/master.routes.js';
import { createOriginCheck } from './middlewares/origin-check.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';

export const app = express();

app.disable('x-powered-by');

if (env.TRUST_PROXY_HOPS > 0) {
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
}

app.use(helmet());

// 角色权限配置整体保存需要 256KB 解析器，且必须先于全局 10KB 注册
app.put(
  '/api/system/roles/:roleId/permission-config',
  express.json({ limit: '256kb' }),
  (_req, _res, next) => next(),
);

app.use(express.json({ limit: '10kb' }));

app.use((req, res, next) => {
  const startAt = Date.now();
  res.on('finish', () => {
    logger.info(
      {
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - startAt,
      },
      'request completed',
    );
  });
  next();
});

app.get('/health', (_req, res) => {
  res.json({ code: 0, message: 'ok', data: { status: 'up' } });
});

app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    max: env.API_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({
        code: ERROR_CODES.TOO_MANY_REQUESTS,
        message: '请求过于频繁，请稍后再试',
        data: null,
      }),
  }),
);

app.use('/api/auth', createOriginCheck({ allowedOrigins: env.ALLOWED_ORIGINS }));
app.use('/api/auth', authRoutes);

app.use('/api/system', createOriginCheck({ allowedOrigins: env.ALLOWED_ORIGINS }));
app.use('/api/system', systemRoutes);

app.use('/api/master', createOriginCheck({ allowedOrigins: env.ALLOWED_ORIGINS }));
app.use('/api/master', masterRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
