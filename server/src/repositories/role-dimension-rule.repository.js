import { pool } from '../db/pool.js';

function executor(connection) {
  return connection ?? pool;
}

export async function listByRole(tenantId, roleId, connection) {
  const [ruleRows] = await executor(connection).execute(
    `SELECT rd.id, rd.dimension_id, bd.code AS dimension_code, bd.is_enabled AS dimension_enabled,
            rd.operator, rd.selection_mode
       FROM role_dimension_rules rd
       JOIN business_dimensions bd ON bd.tenant_id = rd.tenant_id AND bd.id = rd.dimension_id
      WHERE rd.tenant_id = ? AND rd.role_id = ?
      ORDER BY bd.sort_order, bd.id`,
    [tenantId, roleId],
  );

  if (ruleRows.length === 0) return [];

  const ruleIds = ruleRows.map((row) => row.id);
  const placeholders = ruleIds.map(() => '?').join(', ');
  const [valueRows] = await executor(connection).execute(
    `SELECT rv.rule_id, v.id, v.code, v.is_enabled
       FROM role_dimension_rule_values rv
       JOIN business_dimension_values v ON v.tenant_id = rv.tenant_id AND v.id = rv.value_id
      WHERE rv.tenant_id = ? AND rv.rule_id IN (${placeholders})
      ORDER BY v.sort_order, v.id`,
    [tenantId, ...ruleIds],
  );

  const valuesByRule = new Map();
  for (const row of valueRows) {
    const list = valuesByRule.get(row.rule_id) ?? [];
    list.push({ valueId: row.id, code: row.code, isEnabled: Boolean(row.is_enabled) });
    valuesByRule.set(row.rule_id, list);
  }

  return ruleRows.map((row) => ({
    dimensionId: row.dimension_id,
    dimensionCode: row.dimension_code,
    dimensionEnabled: Boolean(row.dimension_enabled),
    operator: row.operator,
    selectionMode: row.selection_mode,
    values: valuesByRule.get(row.id) ?? [],
  }));
}

export async function replaceAll(connection, tenantId, roleId, rules) {
  await connection.execute('DELETE FROM role_dimension_rules WHERE tenant_id = ? AND role_id = ?', [
    tenantId,
    roleId,
  ]);

  for (const rule of rules) {
    const [result] = await connection.execute(
      `INSERT INTO role_dimension_rules (tenant_id, role_id, dimension_id, operator, selection_mode)
       VALUES (?, ?, ?, ?, ?)`,
      [tenantId, roleId, rule.dimensionId, rule.operator, rule.selectionMode],
    );

    if (rule.valueIds.length === 0) continue;

    const values = rule.valueIds.map(() => '(?, ?, ?)').join(', ');
    const params = rule.valueIds.flatMap((valueId) => [tenantId, result.insertId, valueId]);
    await connection.execute(
      `INSERT INTO role_dimension_rule_values (tenant_id, rule_id, value_id) VALUES ${values}`,
      params,
    );
  }
}
