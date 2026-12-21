import { DomainError, ERROR_CODES } from '../utils/errors.js';
import { AUDIT_MODULE, AUDIT_RESULT } from '../models/role-permission.constants.js';

// 用于用户不存在时仍执行一次 bcrypt 校验，避免通过响应时间枚举邮箱
const DUMMY_PASSWORD_HASH = '$2b$12$I5JWWkBTJ4Fxqhe5jQku0.vep382a7HrYwlW6IgA1iGliKFpNzowy';

export function createAuthService({
  userRepository,
  refreshTokenRepository,
  withTransaction,
  hashPassword,
  verifyPassword,
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  expiresIn,
  refreshTokenTtlDays,
  auditService,
}) {
  function toSession(user) {
    return {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
      token: signAccessToken(user),
      tokenType: 'Bearer',
      expiresIn,
    };
  }

  function refreshTokenExpiresIn() {
    return refreshTokenTtlDays * 24 * 60 * 60;
  }

  async function issueRefreshToken(userId, connection) {
    const refreshToken = generateRefreshToken();

    await refreshTokenRepository.create(
      {
        userId,
        tokenHash: hashRefreshToken(refreshToken),
        ttlDays: refreshTokenTtlDays,
      },
      connection,
    );

    return { refreshToken, refreshTokenExpiresIn: refreshTokenExpiresIn() };
  }

  function invalidRefreshToken() {
    return new DomainError('refresh token 无效或已过期', ERROR_CODES.INVALID_REFRESH_TOKEN);
  }

  async function recordLogin({ tenantId, userId, email, result, reason, auditContext }) {
    await auditService.appendIndependent({
      tenantId: tenantId ?? 1,
      actorUserId: userId ?? null,
      actorEmailSnapshot: email,
      module: AUDIT_MODULE.LOGIN,
      action: 'auth.login',
      targetType: 'session',
      targetId: userId ?? '',
      result,
      after: reason ? { reason } : { reason: 'ok' },
      ip: auditContext?.ip ?? '',
      userAgent: auditContext?.userAgent ?? '',
      traceId: auditContext?.traceId ?? '',
    });
  }

  return {
    async register({ email, password }) {
      const normalizedEmail = email.trim().toLowerCase();
      const passwordHash = await hashPassword(password);

      try {
        const user = await userRepository.createUser({ email: normalizedEmail, passwordHash });
        return toSession(user);
      } catch (error) {
        if (error?.code === 'ER_DUP_ENTRY') {
          throw new DomainError('该邮箱已被注册', ERROR_CODES.EMAIL_EXISTS);
        }
        throw error;
      }
    },

    async login({ email, password }, auditContext) {
      const normalizedEmail = email.trim().toLowerCase();
      const user = await userRepository.findAuthAccountByEmail(normalizedEmail);
      const passwordMatched = await verifyPassword(
        password,
        user?.passwordHash ?? DUMMY_PASSWORD_HASH,
      );

      if (!user || !passwordMatched) {
        await recordLogin({
          tenantId: user?.tenantId,
          userId: user?.id,
          email: normalizedEmail,
          result: AUDIT_RESULT.FAILURE,
          reason: 'invalid-credentials',
          auditContext,
        });
        throw new DomainError('邮箱或密码错误', ERROR_CODES.INVALID_CREDENTIALS);
      }

      if (user.status !== 'enabled') {
        await recordLogin({
          tenantId: user.tenantId,
          userId: user.id,
          email: normalizedEmail,
          result: AUDIT_RESULT.FAILURE,
          reason: 'account-disabled',
          auditContext,
        });
        throw new DomainError('账号已禁用，请联系管理员', ERROR_CODES.ACCOUNT_DISABLED);
      }

      await userRepository.touchLastLoginAt(user.id);
      await recordLogin({
        tenantId: user.tenantId,
        userId: user.id,
        email: normalizedEmail,
        result: AUDIT_RESULT.SUCCESS,
        auditContext,
      });

      return { ...toSession(user), ...(await issueRefreshToken(user.id)) };
    },

    async refresh({ refreshToken }) {
      if (!refreshToken) throw invalidRefreshToken();

      const tokenHash = hashRefreshToken(refreshToken);

      const outcome = await withTransaction(async (connection) => {
        const snapshot = await refreshTokenRepository.findByHash(tokenHash, connection);

        if (!snapshot) return { status: 'invalid' };

        // 先锁定用户行，同一用户的刷新串行执行，避免重用吊销与签发交错
        const lockedUser = await userRepository.lockById(snapshot.userId, connection);

        if (!lockedUser) return { status: 'invalid' };

        const record = await refreshTokenRepository.findByHashForUpdate(tokenHash, connection);

        if (!record) return { status: 'invalid' };

        if (record.revokedAt) {
          await refreshTokenRepository.revokeAllByUserId(record.userId, connection);
          return { status: 'reused' };
        }

        if (record.isExpired) return { status: 'expired' };

        const consumed = await refreshTokenRepository.consume(tokenHash, connection);

        if (consumed !== 1) {
          await refreshTokenRepository.revokeAllByUserId(record.userId, connection);
          return { status: 'reused' };
        }

        const user = await userRepository.findAccountById(record.userId, connection);

        if (!user || user.status !== 'enabled' || !user.tenantId) return { status: 'invalid' };

        const issued = await issueRefreshToken(user.id, connection);

        return { status: 'ok', user, ...issued };
      });

      if (outcome.status !== 'ok') throw invalidRefreshToken();

      return {
        ...toSession(outcome.user),
        refreshToken: outcome.refreshToken,
        refreshTokenExpiresIn: outcome.refreshTokenExpiresIn,
      };
    },

    async logout({ refreshToken }) {
      if (!refreshToken) return { deleted: false };

      // 登出即物理删除该会话记录，不保留已登出的 token
      const deleted = await refreshTokenRepository.deleteByHash(hashRefreshToken(refreshToken));

      return { deleted: deleted > 0 };
    },
  };
}
