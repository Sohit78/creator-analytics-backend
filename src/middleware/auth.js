import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { assertSupabaseNoError, supabase } from "../config/db.js";
import { ApiError, asyncHandler } from "../utils/http.js";

export const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    throw new ApiError(401, "Unauthorized");
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwt.secret);
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }

  const { data: user, error } = await supabase
    .from("users")
    .select("id, name, email, role, is_disabled, created_at")
    .eq("id", payload.userId)
    .maybeSingle();

  assertSupabaseNoError(error, "Failed to verify user session");

  if (!user || user.is_disabled) {
    throw new ApiError(401, "User is disabled or does not exist");
  }

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };

  next();
});

export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      throw new ApiError(401, "Unauthorized");
    }

    if (!roles.includes(req.user.role)) {
      throw new ApiError(403, "Forbidden");
    }

    next();
  };
}
