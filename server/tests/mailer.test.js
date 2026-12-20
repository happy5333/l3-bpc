import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createMockMailer } from '../src/clients/mailer/mock.js';
import { createSmtpMailer } from '../src/clients/mailer/smtp.js';

const EXPIRES_AT = '2026-12-20T10:30:00.000Z';
const RESET_URL = 'https://app.example.com/reset-password?token=plain-token';

test('T-14：mock 通道把邮件写入 password-reset.jsonl，内容含重置链接', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bpc-mail-'));

  try {
    const mailer = createMockMailer({ mockDir: path.join(dir, 'outbox'), from: 'no-reply@bpc.local' });
    const result = await mailer.sendPasswordReset({
      to: 'user@example.com',
      resetUrl: RESET_URL,
      expiresAt: EXPIRES_AT,
    });

    assert.deepEqual(result, { delivered: true, channel: 'mock' });

    const content = await readFile(path.join(dir, 'outbox', 'password-reset.jsonl'), 'utf8');
    const record = JSON.parse(content.trim());

    assert.equal(record.to, 'user@example.com');
    assert.equal(record.resetUrl, RESET_URL);
    assert.equal(record.expiresAt, EXPIRES_AT);
    assert.equal(content.includes('plain-token'), true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('T-14：mock 通道目录不可写时向调用方 reject', async () => {
  // 用一个已存在的普通文件充当目录，mkdir 必然失败
  const dir = await mkdtemp(path.join(tmpdir(), 'bpc-mail-'));

  try {
    const filePath = path.join(dir, 'not-a-dir');
    await writeFile(filePath, '', 'utf8');

    const mailer = createMockMailer({ mockDir: filePath, from: 'no-reply@bpc.local' });

    await assert.rejects(() =>
      mailer.sendPasswordReset({ to: 'user@example.com', resetUrl: RESET_URL, expiresAt: EXPIRES_AT }),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('T-15：smtp 通道把收件人、主题与正文交给 transporter，不发起真实网络请求', async () => {
  const sent = [];
  const mailer = createSmtpMailer({
    from: 'no-reply@bpc.local',
    transporter: {
      sendMail: async (message) => {
        sent.push(message);
        return { messageId: 'stub' };
      },
    },
  });

  const result = await mailer.sendPasswordReset({
    to: 'user@example.com',
    resetUrl: RESET_URL,
    expiresAt: EXPIRES_AT,
    ttlMinutes: 30,
  });

  assert.deepEqual(result, { delivered: true, channel: 'smtp' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].from, 'no-reply@bpc.local');
  assert.equal(sent[0].to, 'user@example.com');
  assert.equal(sent[0].subject, '重置你的 BPC 账号密码');
  assert.equal(sent[0].text.includes(RESET_URL), true);
  assert.equal(sent[0].text.includes('30 分钟'), true);
  assert.equal(sent[0].html.includes(RESET_URL), true);
  assert.equal(sent[0].text.includes('仅可使用一次'), true);
});

test('T-15：发送失败向调用方 reject，由调用方记录日志', async () => {
  const mailer = createSmtpMailer({
    from: 'no-reply@bpc.local',
    transporter: {
      sendMail: async () => {
        throw new Error('smtp down');
      },
    },
  });

  await assert.rejects(() =>
    mailer.sendPasswordReset({
      to: 'user@example.com',
      resetUrl: RESET_URL,
      expiresAt: EXPIRES_AT,
    }),
  );
});
