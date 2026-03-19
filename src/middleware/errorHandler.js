import { ApiError } from "../utils/http.js";

export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({ message: err.message });
  }

  if (err?.name === "MulterError") {
    return res.status(400).json({ message: err.message });
  }

  if (err?.code === "ER_DUP_ENTRY" || err?.code === "23505") {
    return res.status(409).json({ message: "A record with the same unique value already exists." });
  }

  console.error(err);
  return res.status(500).json({ message: "Internal server error" });
}
