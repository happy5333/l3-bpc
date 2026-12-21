import { logger } from '../utils/logger.js';

export function createAuditService({ auditRepository }) {
  return {
    // 与业务写操作同事务：失败即抛出，由上层事务回滚业务变更
    async append(connection, event) {
      await auditRepository.insert(connection, event);
    },

    // 独立事务写入：用于登录失败等本身没有业务事务的场景，落库失败不影响响应
    async appendIndependent(event) {
      try {
        await auditRepository.insert(null, event);
      } catch (error) {
        logger.warn({ err: error, action: event?.action }, '审计日志写入失败');
      }
    },

    async purgeExpired(configService, batchSize) {
      const retentionDays = await configService.getNumber('audit.retentionDays');
      const deleted = await auditRepository.deleteOlderThan(
        retentionDays,
        batchSize ?? (await configService.getNumber('audit.purgeBatchSize')),
      );

      if (deleted > 0) {
        logger.info({ deleted, retentionDays }, '审计日志清理完成');
      }

      return deleted;
    },
  };
}
