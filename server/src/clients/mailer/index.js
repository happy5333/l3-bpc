import { createMockMailer } from './mock.js';
import { createSmtpMailer } from './smtp.js';

// 业务层只依赖 sendPasswordReset 这一个接口，不感知通道实现
export function createMailer({ provider, from, mockDir, smtp }) {
  if (provider === 'smtp') {
    return createSmtpMailer({ from, ...smtp });
  }

  return createMockMailer({ from, mockDir });
}
