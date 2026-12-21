const DEFAULTS = {
  'audit.retentionDays': 180,
  'audit.purgeBatchSize': 1000,
};

function parseValue(row) {
  if (!row) return undefined;

  switch (row.value_type) {
    case 'number':
      return Number(row.value);
    case 'boolean':
      return row.value === 'true' || row.value === '1';
    case 'json':
      return JSON.parse(row.value);
    default:
      return row.value;
  }
}

export function createConfigService({ systemParamRepository, logger }) {
  return {
    async get(key, { tenantId = 1, scope = 'tenant', fallback } = {}) {
      try {
        const row = await systemParamRepository.findByKey(scope, scope === 'platform' ? 0 : tenantId, key);
        const value = parseValue(row);
        if (value !== undefined) return value;
      } catch (error) {
        logger.warn({ err: error, key }, '系统参数读取失败，使用默认值');
      }

      return fallback ?? DEFAULTS[key];
    },

    async getNumber(key, options = {}) {
      const value = await this.get(key, options);
      const parsed = Number(value);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULTS[key];
    },
  };
}
