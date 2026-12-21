import { afterEach, describe, expect, it, vi } from 'vitest';
import { withAuthLock } from '@/utils/auth-lock';

type LocksLike = { request: (name: string, callback: () => Promise<unknown>) => Promise<unknown> };

const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');

function stubLocks(locks: LocksLike) {
  Object.defineProperty(navigator, 'locks', { value: locks, configurable: true });
}

afterEach(() => {
  if (originalLocks) {
    Object.defineProperty(navigator, 'locks', originalLocks);
  } else {
    Reflect.deleteProperty(navigator, 'locks');
  }
});

describe('T-35 跨标签页串行化刷新与登出', () => {
  it('支持 Web Locks 时以 bpc-auth-session 独占锁执行任务', async () => {
    const request = vi.fn((_name: string, callback: () => Promise<unknown>) => callback());

    stubLocks({ request });

    const task = vi.fn().mockResolvedValue('done');

    await expect(withAuthLock(task)).resolves.toBe('done');
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe('bpc-auth-session');
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('不支持 Web Locks 时退化为标签页内直接执行', async () => {
    Reflect.deleteProperty(navigator, 'locks');

    const task = vi.fn().mockResolvedValue('done');

    await expect(withAuthLock(task)).resolves.toBe('done');
    expect(task).toHaveBeenCalledTimes(1);
  });
});
