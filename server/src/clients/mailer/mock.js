import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

// 开发通道：把邮件追加到本地 JSONL 文件，不写日志（重置链接禁止出现在日志字段中）
export function createMockMailer({ mockDir, from }) {
  const outboxDir = path.resolve(mockDir);
  const outboxFile = path.join(outboxDir, 'password-reset.jsonl');

  return {
    async sendPasswordReset({ to, resetUrl, expiresAt }) {
      await mkdir(outboxDir, { recursive: true });
      await appendFile(
        outboxFile,
        `${JSON.stringify({ from, to, resetUrl, expiresAt, createdAt: new Date().toISOString() })}\n`,
        'utf8',
      );

      return { delivered: true, channel: 'mock' };
    },
  };
}
