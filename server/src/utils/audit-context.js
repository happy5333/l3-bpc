export function auditContextFromRequest(req) {
  return {
    tenantId: req.tenant?.tenantId,
    actorUserId: req.tenant?.userId,
    actorEmailSnapshot: req.tenant?.email ?? '',
    ip: req.ip ?? '',
    userAgent: req.get('user-agent') ?? '',
    traceId: req.get('x-request-id') ?? '',
  };
}
