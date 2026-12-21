// 跨标签页串行化刷新与登出：同一时刻只允许一个标签页使用 refresh Cookie，
// 避免多个标签页并发轮换同一 token 被服务端判定为重用而全部登出。
const AUTH_LOCK_NAME = 'bpc-auth-session';

export function withAuthLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(AUTH_LOCK_NAME, () => task()) as Promise<T>;
  }

  // 不支持 Web Locks 的环境退化为标签页内单飞
  return task();
}
