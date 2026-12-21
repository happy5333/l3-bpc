import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';

const DEFAULT_TENANT_ID = 1;
const BCRYPT_COST = 12;

const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
const displayName = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || '系统管理员';

if (!email) {
  console.warn('未配置 BOOTSTRAP_ADMIN_EMAIL，跳过引导管理员种子（系统管理接口将对所有人返回 403）');
  process.exit(0);
}

const connection = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  charset: 'utf8mb4',
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
});

try {
  await connection.beginTransaction();

  const [existing] = await connection.execute(
    'SELECT id FROM users WHERE email = ? LIMIT 1',
    [email],
  );

  let userId = existing[0]?.id;

  if (!userId) {
    if (!password) {
      throw new Error('引导管理员不存在，且未配置 BOOTSTRAP_ADMIN_PASSWORD，无法创建账号');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    const [created] = await connection.execute(
      'INSERT INTO users (tenant_id, email, password_hash, display_name) VALUES (?, ?, ?, ?)',
      [DEFAULT_TENANT_ID, email, passwordHash, displayName],
    );
    userId = created.insertId;
    console.log(`已创建引导管理员账号：${email}`);
  }

  const [roles] = await connection.execute(
    "SELECT id FROM roles WHERE tenant_id = ? AND code = 'super_admin' LIMIT 1",
    [DEFAULT_TENANT_ID],
  );

  if (roles.length === 0) {
    throw new Error('未找到 super_admin 内置角色，请先执行迁移 009');
  }

  await connection.execute(
    'INSERT IGNORE INTO user_roles (tenant_id, user_id, role_id) VALUES (?, ?, ?)',
    [DEFAULT_TENANT_ID, userId, roles[0].id],
  );

  await connection.commit();
  console.log(`引导管理员已就绪：${email}（super_admin）`);
} catch (error) {
  await connection.rollback().catch(() => {});
  throw error;
} finally {
  await connection.end();
}
