export function diffStringSets(before, after) {
  const beforeSet = new Set(before);
  const afterSet = new Set(after);

  return {
    added: [...afterSet].filter((item) => !beforeSet.has(item)).sort(),
    removed: [...beforeSet].filter((item) => !afterSet.has(item)).sort(),
  };
}

export function diffFieldGrants(before, after) {
  const keyOf = (grant) => `${grant.menuCode}.${grant.fieldCode}`;
  const beforeMap = new Map(before.map((grant) => [keyOf(grant), grant]));
  const afterMap = new Map(after.map((grant) => [keyOf(grant), grant]));
  const changed = [];

  for (const [key, grant] of afterMap) {
    const previous = beforeMap.get(key);

    if (
      !previous ||
      previous.canView !== grant.canView ||
      previous.canMask !== grant.canMask ||
      previous.canEdit !== grant.canEdit ||
      previous.canExport !== grant.canExport
    ) {
      changed.push({
        field: key,
        before: previous
          ? {
              canView: previous.canView,
              canMask: previous.canMask,
              canEdit: previous.canEdit,
              canExport: previous.canExport,
            }
          : null,
        after: {
          canView: grant.canView,
          canMask: grant.canMask,
          canEdit: grant.canEdit,
          canExport: grant.canExport,
        },
      });
    }
  }

  for (const [key, grant] of beforeMap) {
    if (!afterMap.has(key)) {
      changed.push({
        field: key,
        before: {
          canView: grant.canView,
          canMask: grant.canMask,
          canEdit: grant.canEdit,
          canExport: grant.canExport,
        },
        after: null,
      });
    }
  }

  return changed;
}

export function diffDimensionRules(before, after) {
  const keyOf = (rule) => rule.dimensionCode;
  const beforeMap = new Map(before.map((rule) => [keyOf(rule), rule]));
  const afterMap = new Map(after.map((rule) => [keyOf(rule), rule]));
  const changed = [];

  for (const [key, rule] of afterMap) {
    const previous = beforeMap.get(key);
    const previousValues = new Set((previous?.values ?? []).map((item) => item.code ?? item));
    const nextValues = new Set((rule.values ?? rule.valueCodes ?? []).map((item) => item.code ?? item));

    const same =
      previous &&
      previous.operator === rule.operator &&
      previous.selectionMode === rule.selectionMode &&
      previousValues.size === nextValues.size &&
      [...nextValues].every((code) => previousValues.has(code));

    if (!same) {
      changed.push({
        dimension: key,
        before: previous
          ? {
              operator: previous.operator,
              selectionMode: previous.selectionMode,
              values: [...previousValues].sort(),
            }
          : null,
        after: {
          operator: rule.operator,
          selectionMode: rule.selectionMode,
          values: [...nextValues].sort(),
        },
      });
    }
  }

  for (const [key, rule] of beforeMap) {
    if (!afterMap.has(key)) {
      changed.push({
        dimension: key,
        before: {
          operator: rule.operator,
          selectionMode: rule.selectionMode,
          values: (rule.values ?? []).map((item) => item.code ?? item).sort(),
        },
        after: null,
      });
    }
  }

  return changed;
}
