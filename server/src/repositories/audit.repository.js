import { pool } from '../db/pool.js';
import { stableStringify } from '../utils/stable-json.js';

function executor(connection) {
  return connection ?? pool;
}

export async function insert(connection, event) {
  await executor(connection).execute(
    `INSERT INTO audit_logs
       (tenant_id, actor_user_id, actor_email_snapshot, module, action, target_type, target_id,
        result, before_json, after_json, diff_json, ip, user_agent, trace_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      event.tenantId,
      event.actorUserId ?? null,
      (event.actorEmailSnapshot ?? '').slice(0, 191),
      event.module,
      event.action,
      event.targetType,
      String(event.targetId ?? '').slice(0, 64),
      event.result,
      stableStringify(event.before),
      stableStringify(event.after),
      stableStringify(event.diff),
      (event.ip ?? '').slice(0, 45),
      (event.userAgent ?? '').slice(0, 255),
      (event.traceId ?? '').slice(0, 64),
    ],
  );
}

export async function deleteOlderThan(retentionDays, batchSize = 1000) {
  let deleted = 0;

  for (;;) {
    const [result] = await pool.execute(
      'DELETE FROM audit_logs WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY) LIMIT ?',
      [retentionDays, batchSize],
    );

    deleted += result.affectedRows;
    if (result.affectedRows < batchSize) break;
  }

  return deleted;
}
