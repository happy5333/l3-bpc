function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);

  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = normalize(value[key]);
        return acc;
      }, {});
  }

  return value;
}

// 审计快照必须键序稳定，否则同一份数据会产生不同的字符串与无意义的差异
export function stableStringify(value) {
  if (value === undefined || value === null) return null;
  return JSON.stringify(normalize(value));
}
