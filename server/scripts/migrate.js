import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');
const BASELINE = ['001', '002', '003'];

const command = process.argv[2] ?? 'up';

function createConnection() {
  return mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    multipleStatements: true,
    charset: 'utf8mb4',
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
  });
}

async function readMigrationFiles() {
  const files = await fs.readdir(MIGRATIONS_DIR);
  return files.filter((file) => file.endsWith('.sql') && !file.endsWith('.down.sql')).sort();
}

function versionOf(file) {
  return file.slice(0, 3);
}

async function ensureTable(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
      \`version\` VARCHAR(20) NOT NULL COMMENT '迁移编号',
      \`name\` VARCHAR(200) NOT NULL COMMENT '迁移文件名',
      \`applied_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '执行时间',
      PRIMARY KEY (\`version\`)
    ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci COMMENT = '数据库迁移记录'
  `);
}

async function appliedVersions(connection) {
  const [rows] = await connection.query('SELECT version FROM schema_migrations ORDER BY version');
  return new Set(rows.map((row) => row.version));
}

// 001–003 在引入迁移执行器之前已手工执行，首次运行时做一次基线登记，避免重复执行
async function baseline(connection, applied) {
  if (applied.size > 0) return;

  const [tables] = await connection.query("SHOW TABLES LIKE 'users'");
  if (tables.length === 0) return;

  const files = await readMigrationFiles();

  for (const file of files) {
    const version = versionOf(file);
    if (!BASELINE.includes(version)) continue;
    await connection.query(
      'INSERT IGNORE INTO schema_migrations (version, name) VALUES (?, ?)',
      [version, file],
    );
    applied.add(version);
  }
}

async function up(connection) {
  await ensureTable(connection);
  const applied = await appliedVersions(connection);
  await baseline(connection, applied);

  const files = await readMigrationFiles();
  let executed = 0;

  for (const file of files) {
    const version = versionOf(file);
    if (applied.has(version)) continue;

    const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    process.stdout.write(`apply ${file} ... `);
    await connection.query(sql);
    await connection.query('INSERT INTO schema_migrations (version, name) VALUES (?, ?)', [
      version,
      file,
    ]);
    process.stdout.write('ok\n');
    executed += 1;
  }

  console.log(executed === 0 ? '数据库已是最新版本' : `已执行 ${executed} 个迁移`);
}

async function down(connection) {
  await ensureTable(connection);
  const [rows] = await connection.query(
    'SELECT version, name FROM schema_migrations ORDER BY version DESC LIMIT 1',
  );

  if (rows.length === 0) {
    console.log('没有可回滚的迁移');
    return;
  }

  const { version, name } = rows[0];

  if (BASELINE.includes(version)) {
    throw new Error(`拒绝回滚基线迁移 ${name}`);
  }

  const downFile = name.replace(/\.sql$/, '.down.sql');
  const sql = await fs.readFile(path.join(MIGRATIONS_DIR, downFile), 'utf8');
  process.stdout.write(`rollback ${downFile} ... `);
  await connection.query(sql);
  await connection.query('DELETE FROM schema_migrations WHERE version = ?', [version]);
  process.stdout.write('ok\n');
}

async function status(connection) {
  await ensureTable(connection);
  const applied = await appliedVersions(connection);
  const files = await readMigrationFiles();

  for (const file of files) {
    console.log(`${applied.has(versionOf(file)) ? '[x]' : '[ ]'} ${file}`);
  }
}

const connection = await createConnection();

try {
  if (command === 'up') await up(connection);
  else if (command === 'down') await down(connection);
  else if (command === 'status') await status(connection);
  else throw new Error(`未知命令：${command}，可用 up | down | status`);
} finally {
  await connection.end();
}
