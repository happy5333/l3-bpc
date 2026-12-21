import pino from 'pino';
import { env, isProduction } from '../config/env.js';

export const logger = pino({
  level: isProduction ? 'info' : 'debug',
  base: { service: 'bpc-server', env: env.NODE_ENV },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.body.password',
      'req.body.refreshToken',
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      'passwordHash',
      'password_hash',
      'token',
      'accessToken',
      'refreshToken',
      'authorization',
      // pino 的 err 序列化会带出 Error 的自有属性，需单独覆盖
      'err.password',
      'err.passwordHash',
      'err.password_hash',
      'err.token',
      'err.accessToken',
      'err.refreshToken',
      'err.authorization',
      'err.config.headers.authorization',
      'err.config.headers.cookie',
      'err.response.config.headers.authorization',
      'err.response.config.headers.cookie',
    ],
    censor: '[REDACTED]',
  },
});
