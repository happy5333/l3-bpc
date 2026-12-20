import 'dotenv/config';
import { app } from './app.js';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { logger } from './utils/logger.js';
import * as refreshTokenRepository from './repositories/refresh-token.repository.js';
import * as passwordResetTokenRepository from './repositories/password-reset-token.repository.js';

// 两段清理各自 try/catch：任一失败不影响另一段
async function purgeExpiredTokens() {
  try {
    const deleted = await refreshTokenRepository.deleteExpired();

    if (deleted > 0) logger.info({ deleted }, 'expired refresh tokens purged');
  } catch (error) {
    logger.error({ err: error }, 'failed to purge expired refresh tokens');
  }

  try {
    const deleted = await passwordResetTokenRepository.deleteExpired();

    if (deleted > 0) logger.info({ deleted }, 'expired password reset tokens purged');
  } catch (error) {
    logger.error({ err: error }, 'failed to purge expired password reset tokens');
  }
}

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'server started');
  purgeExpiredTokens();
});

const cleanupTimer = setInterval(purgeExpiredTokens, env.TOKEN_CLEANUP_INTERVAL_MINUTES * 60_000);
cleanupTimer.unref();

async function shutdown(signal) {
  logger.info({ signal }, 'shutting down');
  clearInterval(cleanupTimer);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
