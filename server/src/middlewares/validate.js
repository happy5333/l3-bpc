import { AppError, ERROR_CODES } from '../utils/errors.js';

export function validate(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const message = result.error.issues[0]?.message ?? '参数校验失败';
      return next(new AppError(message, 400, ERROR_CODES.INVALID_PARAM));
    }

    req.body = result.data;
    next();
  };
}
