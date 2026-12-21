import { DomainError, ERROR_CODES } from '../../utils/errors.js';

export function createBusinessDimensionService({ dimensionRepository }) {
  return {
    // L3-BPC-SPEC-005 §7.4：维度列表不分页，关键字命中维度名或任一启用值名时返回该维度
    async list(tenantId, query) {
      const keyword = (query.keyword ?? '').trim();
      const dimensions = await dimensionRepository.listDimensions({ tenantId, keyword });

      const items = [];

      for (const dimension of dimensions) {
        const nameMatched = keyword
          ? dimension.code.toLowerCase().includes(keyword.toLowerCase()) ||
            dimension.nameKey.toLowerCase().includes(keyword.toLowerCase())
          : false;
        const valueMatched = keyword ? dimension.matchedValueCount > 0 : false;

        if (keyword && !nameMatched && !valueMatched) continue;

        items.push({
          code: dimension.code,
          nameKey: dimension.nameKey,
          valueCount: dimension.valueCount,
          matchedBy: !keyword ? 'none' : nameMatched && valueMatched ? 'both' : nameMatched ? 'name' : 'value',
        });
      }

      return { dimensions: items };
    },

    // L3-BPC-SPEC-005 §7.5：值列表默认 5 条/页，支持 5/10/20
    async listValues(tenantId, dimensionCode, query) {
      const dimension = await dimensionRepository.findByCode(tenantId, dimensionCode);

      if (!dimension || !dimension.isEnabled) {
        throw new DomainError('维度不存在或已停用', ERROR_CODES.DIMENSION_NOT_FOUND);
      }

      const page = query.page ?? 1;
      const pageSize = query.pageSize ?? 5;

      const [items, total] = await Promise.all([
        dimensionRepository.listValues({
          tenantId,
          dimensionId: dimension.id,
          page,
          pageSize,
        }),
        dimensionRepository.countValues({ tenantId, dimensionId: dimension.id }),
      ]);

      return {
        dimensionCode: dimension.code,
        items: items.map((item) => ({ code: item.code, label: item.label })),
        page,
        pageSize,
        total,
      };
    },
  };
}
