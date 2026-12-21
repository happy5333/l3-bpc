import {
  AppError,
  DomainError,
  DOMAIN_ERROR_STATUS,
  ERROR_CODES,
} from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(_req, res) {
  res.status(404).json({ code: ERROR_CODES.ROUTE_NOT_FOUND, message: '接口不存在', data: null });
}

export function errorHandler(err, req, res, _next) {
  if (err?.type === 'entity.too.large') {
    logger.warn({ path: req.path }, 'request body too large');
    return res.status(413).json({
      code: ERROR_CODES.PAYLOAD_TOO_LARGE,
      message: '请求体超过允许的大小',
      data: null,
    });
  }

  if (err?.type === 'entity.parse.failed') {
    logger.warn({ path: req.path }, 'invalid json body');
    return res
      .status(400)
      .json({ code: ERROR_CODES.INVALID_PARAM, message: '请求体不是合法的 JSON', data: null });
  }

  if (err instanceof DomainError && err.isOperational) {
    const statusCode = DOMAIN_ERROR_STATUS[err.code] ?? 400;
    logger.warn({ code: err.code, statusCode, path: req.path }, err.message);
    return res
      .status(statusCode)
      .json({ code: err.code, message: err.message, data: err.details ?? null });
  }

  if (err instanceof AppError && err.isOperational) {
    logger.warn({ code: err.code, statusCode: err.statusCode, path: req.path }, err.message);
    return res
      .status(err.statusCode)
      .json({ code: err.code, message: err.message, data: err.details ?? null });
  }

  logger.error({ err, path: req.path }, 'unhandled error');
  return res.status(500).json({ code: ERROR_CODES.INTERNAL, message: '服务异常，请稍后再试', data: null });
}
