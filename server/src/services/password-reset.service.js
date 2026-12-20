import { DomainError, ERROR_CODES } from '../utils/errors.js';
import { AUDIT_MODULE, AUDIT_RESULT } from '../models/role-permission.constants.js';

// 两个分支（邮箱存在 / 不存在）必须逐字节一致，且与冷却中间件的响应体保持一致
const RESET_ACCEPTED = { accepted: true };

function toIso(value) {
  return value ? new Date(value).toISOString() : null;
}

export function createPasswordResetService({
  userRepository,
  refreshTokenRepository,
  passwordResetTokenRepository,
  withTransaction,
  hashPassword,
  generatePasswordResetToken,
  hashPasswordResetToken,
  mailer,
  auditService,
  logger,
  frontendBaseUrl,
  tokenTtlMinutes,
}) {
  function invalidToken() {
    // 唯一失败码：不区分不存在 / 已使用 / 已过期 / 被新令牌顶替
    return new DomainError('重置链接无效或已过期，请重新申请', ERROR_CODES.RESET_TOKEN_INVALID);
  }

  function buildResetUrl(token) {
    return `${frontendBaseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  }

  function recordRequest({ tenantId, userId, email, result, reason, expiresAt, auditContext }) {
    return auditService.appendIndependent({
      tenantId: tenantId ?? 1,
      actorUserId: userId ?? null,
      actorEmailSnapshot: email,
      module: AUDIT_MODULE.PASSWORD,
      action: 'auth.password.request',
      targetType: 'user',
      targetId: userId ?? '',
      result,
      after: reason ? { reason } : { expiresAt: toIso(expiresAt) },
      ip: auditContext?.ip ?? '',
      userAgent: auditContext?.userAgent ?? '',
      traceId: auditContext?.traceId ?? '',
    });
  }

  // 事务提交后异步投递：不阻塞响应，发送失败只记 error 日志，且不记录链接与令牌
  async function deliver({ to, userId, resetUrl, expiresAt }) {
    try {
      await mailer.sendPasswordReset({ to, resetUrl, expiresAt, ttlMinutes: tokenTtlMinutes });
    } catch (error) {
      logger.error({ err: error, userId }, '密码重置邮件投递失败');
    }
  }

  return {
    async requestReset({ email }, auditContext) {
      const user = await userRepository.findAuthAccountByEmail(email);

      // 邮箱不存在：不写库、不发信、不写审计，响应与命中完全一致
      if (!user) return RESET_ACCEPTED;

      // 禁用账号不发信，但仍返回统一成功，避免成为状态推断信标
      if (user.status !== 'enabled') {
        await recordRequest({
          tenantId: user.tenantId,
          userId: user.id,
          email: user.email,
          result: AUDIT_RESULT.FAILURE,
          reason: 'account-disabled',
          auditContext,
        });

        return RESET_ACCEPTED;
      }

      const token = generatePasswordResetToken();
      const tokenHash = hashPasswordResetToken(token);

      const record = await withTransaction(async (connection) => {
        // 作废旧令牌（FR-5）后写入新令牌，两步同事务
        await passwordResetTokenRepository.invalidateByUserId(user.id, connection);

        return passwordResetTokenRepository.create(
          {
            userId: user.id,
            tokenHash,
            ttlMinutes: tokenTtlMinutes,
            requestedIp: auditContext?.ip ?? '',
          },
          connection,
        );
      });

      void deliver({
        to: user.email,
        userId: user.id,
        resetUrl: buildResetUrl(token),
        expiresAt: record.expiresAt,
      });

      await recordRequest({
        tenantId: user.tenantId,
        userId: user.id,
        email: user.email,
        result: AUDIT_RESULT.SUCCESS,
        expiresAt: record.expiresAt,
        auditContext,
      });

      return RESET_ACCEPTED;
    },

    // 只读校验，不消费令牌、不写审计
    async verifyToken({ token }) {
      const record = await passwordResetTokenRepository.findByHash(hashPasswordResetToken(token));

      if (!record || record.usedAt || record.isExpired) return { valid: false };

      return { valid: true, expiresAt: toIso(record.expiresAt) };
    },

    async resetPassword({ token, password }, auditContext) {
      const tokenHash = hashPasswordResetToken(token);
      // 哈希在事务外完成：bcrypt 耗时较长，不应占用行锁
      const passwordHash = await hashPassword(password);

      let userId;

      try {
        userId = await withTransaction(async (connection) => {
          const record = await passwordResetTokenRepository.findByHash(tokenHash, connection);

          if (!record) throw invalidToken();

          // 条件更新是并发胜负裁决：同一令牌只有一次 affectedRows = 1
          const consumed = await passwordResetTokenRepository.consume(tokenHash, connection);

          if (consumed !== 1) throw invalidToken();

          // 审计的租户归属必须来自用户记录，不能依赖请求侧推断
          const account = await userRepository.findAuthAccountById(record.userId, connection);

          // 物理删除旧会话，避免旧令牌刷新时命中 reuse 检测连带吊销新会话
          await refreshTokenRepository.deleteAllByUserId(record.userId, connection);

          const updated = await userRepository.resetPassword(
            { id: record.userId, passwordHash },
            connection,
          );

          if (updated !== 1) throw invalidToken();

          await auditService.append(connection, {
            tenantId: account?.tenantId ?? 1,
            actorUserId: record.userId,
            actorEmailSnapshot: account?.email ?? '',
            module: AUDIT_MODULE.PASSWORD,
            action: 'auth.password.reset',
            targetType: 'user',
            targetId: record.userId,
            result: AUDIT_RESULT.SUCCESS,
            after: { passwordChanged: true },
            ip: auditContext?.ip ?? '',
            userAgent: auditContext?.userAgent ?? '',
            traceId: auditContext?.traceId ?? '',
          });

          return record.userId;
        });
      } catch (error) {
        if (error instanceof DomainError && error.code === ERROR_CODES.RESET_TOKEN_INVALID) {
          // 失败审计走独立事务：业务事务已回滚，审计需单独落库
          await auditService.appendIndependent({
            tenantId: 1,
            actorUserId: null,
            actorEmailSnapshot: '',
            module: AUDIT_MODULE.PASSWORD,
            action: 'auth.password.reset',
            targetType: 'user',
            targetId: '',
            result: AUDIT_RESULT.FAILURE,
            after: { reason: 'invalid-token' },
            ip: auditContext?.ip ?? '',
            userAgent: auditContext?.userAgent ?? '',
            traceId: auditContext?.traceId ?? '',
          });
        }

        throw error;
      }

      return { reset: true, userId };
    },
  };
}
