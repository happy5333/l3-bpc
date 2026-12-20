import nodemailer from 'nodemailer';
import { buildPasswordResetMessage } from './template.js';

const SEND_TIMEOUT_MS = 10_000;

// 生产通道：发送失败向调用方 reject，由调用方记录 error 日志（不记录链接与令牌）
export function createSmtpMailer({ host, port, secure, user, password, from, transporter }) {
  const client =
    transporter ??
    nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass: password },
      connectionTimeout: SEND_TIMEOUT_MS,
      greetingTimeout: SEND_TIMEOUT_MS,
      socketTimeout: SEND_TIMEOUT_MS,
    });

  return {
    async sendPasswordReset({ to, resetUrl, expiresAt, ttlMinutes }) {
      const message = buildPasswordResetMessage({ to, resetUrl, expiresAt, ttlMinutes });

      await client.sendMail({
        from,
        to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });

      return { delivered: true, channel: 'smtp' };
    },
  };
}
