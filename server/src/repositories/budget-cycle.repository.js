import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

function mapCycle(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
    isCurrent: Boolean(row.is_current),
  };
}

export async function list({ tenantId, status, year }, connection) {
  const where = ['tenant_id = ?'];
  const params = [tenantId];

  if (status) {
    where.push('status = ?');
    params.push(status);
  }

  if (year) {
    where.push('(YEAR(start_date) = ? OR YEAR(end_date) = ?)');
    params.push(year, year);
  }

  const [rows] = await executor(connection).execute(
    `SELECT id, code, name, start_date, end_date, status, is_current
       FROM budget_cycles
      WHERE ${where.join(' AND ')}
      ORDER BY start_date DESC, id DESC`,
    params,
  );

  return rows.map(mapCycle);
}

export async function findById(tenantId, cycleId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, code, name, start_date, end_date, status, is_current FROM budget_cycles WHERE tenant_id = ? AND id = ? LIMIT 1',
    [tenantId, cycleId],
  );

  return rows[0] ? mapCycle(rows[0]) : null;
}

export async function findForUpdate(tenantId, cycleId, connection) {
  const [rows] = await executor(connection).execute(
    'SELECT id, code, name, start_date, end_date, status, is_current FROM budget_cycles WHERE tenant_id = ? AND id = ? LIMIT 1 FOR UPDATE',
    [tenantId, cycleId],
  );

  return rows[0] ? mapCycle(rows[0]) : null;
}

export async function findOverlapping(tenantId, startDate, endDate, excludeId, connection) {
  // 区间相交：(已有开始 <= 新结束) 且 (已有结束 >= 新开始)
  const params = [tenantId, endDate, startDate, 'closed'];
  let sql =
    'SELECT id, code, name FROM budget_cycles WHERE tenant_id = ? AND start_date <= ? AND end_date >= ? AND status <> ?';

  if (excludeId) {
    sql += ' AND id <> ?';
    params.push(excludeId);
  }

  sql += ' LIMIT 1';
  const [rows] = await executor(connection).execute(sql, params);

  return rows[0] ? { id: rows[0].id, code: rows[0].code, name: rows[0].name } : null;
}

export async function create({ tenantId, code, name, startDate, endDate, status, isCurrent }, connection) {
  const [result] = await executor(connection).execute(
    `INSERT INTO budget_cycles (tenant_id, code, name, start_date, end_date, status, is_current)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [tenantId, code, name, startDate, endDate, status, isCurrent ? 1 : 0],
  );

  return result.insertId;
}

export async function update({ tenantId, cycleId, name, startDate, endDate }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE budget_cycles SET name = ?, start_date = ?, end_date = ? WHERE tenant_id = ? AND id = ?',
    [name, startDate, endDate, tenantId, cycleId],
  );

  return result.affectedRows;
}

export async function updateCode({ tenantId, cycleId, code }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE budget_cycles SET code = ? WHERE tenant_id = ? AND id = ?',
    [code, tenantId, cycleId],
  );

  return result.affectedRows;
}

export async function updateStatus({ tenantId, cycleId, status }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE budget_cycles SET status = ? WHERE tenant_id = ? AND id = ?',
    [status, tenantId, cycleId],
  );

  return result.affectedRows;
}

export async function clearCurrentFlag(tenantId, excludeId, connection) {
  const params = [tenantId];
  let sql = 'UPDATE budget_cycles SET is_current = 0 WHERE tenant_id = ? AND is_current = 1';

  if (excludeId) {
    sql += ' AND id <> ?';
    params.push(excludeId);
  }

  await executor(connection).execute(sql, params);
}

export async function setCurrent({ tenantId, cycleId, isCurrent }, connection) {
  const [result] = await executor(connection).execute(
    'UPDATE budget_cycles SET is_current = ? WHERE tenant_id = ? AND id = ?',
    [isCurrent ? 1 : 0, tenantId, cycleId],
  );

  return result.affectedRows;
}

export async function remove({ tenantId, cycleId }, connection) {
  const [result] = await executor(connection).execute(
    'DELETE FROM budget_cycles WHERE tenant_id = ? AND id = ?',
    [tenantId, cycleId],
  );

  return result.affectedRows;
}

export async function listOptions(tenantId, connection) {
  const [rows] = await executor(connection).execute(
    `SELECT id, code, name, start_date, end_date, status, is_current
       FROM budget_cycles
      WHERE tenant_id = ? AND status <> 'draft'
      ORDER BY is_current DESC, start_date DESC, id DESC`,
    [tenantId],
  );

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    status: row.status,
    isCurrent: Boolean(row.is_current),
    label: `${row.name}（${String(row.start_date).slice(0, 10)} ~ ${String(row.end_date).slice(0, 10)}）`,
  }));
}
