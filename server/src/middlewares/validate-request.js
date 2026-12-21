import { AppError, ERROR_CODES } from '../utils/errors.js';

function formatIssues(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

// 支持 params / query / body 三处同时校验，校验通过后以解析结果覆盖原始值
export function validateRequest(schemas) {
  return function validateMiddleware(req, _res, next) {
    for (const source of ['params', 'query', 'body']) {
      const schema = schemas[source];
      if (!schema) continue;

      const result = schema.safeParse(req[source] ?? {});

      if (!result.success) {
        const error = new AppError('参数校验失败', 400, ERROR_CODES.INVALID_PARAM);
        error.details = formatIssues(result.error);
        next(error);
        return;
      }

      if (source === 'query') {
        Object.defineProperty(req, 'validatedQuery', { value: result.data, writable: false });
        req.query = result.data;
      } else {
        req[source] = result.data;
      }
    }

    next();
  };
}
