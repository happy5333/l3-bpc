import { permissionCatalogService, businessDimensionService } from '../../container.js';

export async function getCatalog(req, res, next) {
  try {
    const data = await permissionCatalogService.getCatalog(req.tenant.tenantId);
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function listDimensions(req, res, next) {
  try {
    const data = await businessDimensionService.list(req.tenant.tenantId, req.query);
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}

export async function listDimensionValues(req, res, next) {
  try {
    const data = await businessDimensionService.listValues(
      req.tenant.tenantId,
      req.params.dimensionCode,
      req.query,
    );
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    next(error);
  }
}
