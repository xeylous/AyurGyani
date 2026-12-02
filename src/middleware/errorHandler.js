import { logEvent } from "../logging/logger.js";

export function errorHandler(err, req, res, next) {
  const status = err.statusCode || err.status || 500;
  const message = err.message || "Internal Server Error";

  logEvent("error", "http_error", {
    method: req.method,
    path: req.originalUrl,
    status,
    error: message
  });

  res.status(status).json({
    success: false,
    error: message,
    timestamp: new Date().toISOString()
  });
}
