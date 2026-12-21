// 登录态失效时的跳转出口，独立成模块以便测试替换（jsdom 无法改写 window.location）
export function redirectToLogin(): void {
  if (window.location.pathname !== '/login') {
    window.location.assign('/login');
  }
}
