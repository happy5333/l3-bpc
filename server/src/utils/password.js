import bcrypt from 'bcryptjs';

// bcrypt 成本因子固定为 12，足够抵御离线爆破，单次哈希约百毫秒级
const BCRYPT_COST = 12;

export function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, BCRYPT_COST);
}

export function verifyPassword(plainPassword, passwordHash) {
  return bcrypt.compare(plainPassword, passwordHash);
}
