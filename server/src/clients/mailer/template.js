export const PASSWORD_RESET_SUBJECT = '重置你的 BPC 账号密码';

function formatExpiresAt(expiresAt) {
  const date = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);

  return Number.isNaN(date.getTime()) ? String(expiresAt) : date.toISOString();
}

// 正文只包含链接与有效期；链接与令牌不得进入日志、审计与响应体
export function buildPasswordResetMessage({ to, resetUrl, expiresAt, ttlMinutes }) {
  const expiresText = formatExpiresAt(expiresAt);
  const ttlText = ttlMinutes ? `${ttlMinutes} 分钟` : '30 分钟';

  const text = [
    '你好：',
    '',
    `我们收到了重置 BPC 账号密码的请求，请在 ${ttlText} 内打开下面的链接设置新密码：`,
    resetUrl,
    '',
    `链接有效期至：${expiresText}（UTC）`,
    '',
    '链接仅可使用一次。如果这不是你本人的操作，请忽略本邮件，你的密码不会被修改。',
  ].join('\n');

  const html = [
    '<p>你好：</p>',
    `<p>我们收到了重置 BPC 账号密码的请求，请在 ${ttlText} 内打开下面的链接设置新密码：</p>`,
    `<p><a href="${resetUrl}">${resetUrl}</a></p>`,
    `<p>链接有效期至：${expiresText}（UTC）</p>`,
    '<p>链接仅可使用一次。如果这不是你本人的操作，请忽略本邮件，你的密码不会被修改。</p>',
  ].join('');

  return { to, subject: PASSWORD_RESET_SUBJECT, text, html };
}
