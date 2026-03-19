import { ApiError } from "../utils/http.js";

export function errorHandler(err, req, res, _next) {
  const timestamp = new Date().toISOString();
  const route = `${req.method} ${req.originalUrl}`;

  if (err instanceof ApiError) {
    console.warn(`[${timestamp}] API_ERROR ${route} -> ${err.statusCode} ${err.message}`);
    return res.status(err.statusCode).json({ message: err.message });
  }

  if (err?.name === "MulterError") {
    console.warn(`[${timestamp}] MULTER_ERROR ${route} -> 400 ${err.message}`);
    return res.status(400).json({ message: err.message });
  }

  if (err?.code === "ER_DUP_ENTRY" || err?.code === "23505") {
    console.warn(`[${timestamp}] DUPLICATE_ERROR ${route} -> 409`);
    return res.status(409).json({ message: "A record with the same unique value already exists." });
  }

  console.error(`[${timestamp}] UNHANDLED_ERROR ${route}`, err);
  return res.status(500).json({ message: "Internal server error" });
}
