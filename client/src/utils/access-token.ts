// access token 仅保存在内存：刷新页面后由 httpOnly Cookie 静默刷新重新签发
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string) {
  accessToken = token;
}

export function clearAccessToken() {
  accessToken = null;
}
