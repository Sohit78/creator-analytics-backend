import { createClient } from "@supabase/supabase-js";
import { env } from "./env.js";
import { ApiError } from "../utils/http.js";

export const supabase = createClient(env.supabase.url, env.supabase.serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

export function assertSupabaseNoError(error, fallbackMessage = "Database operation failed") {
  if (!error) {
    return;
  }

  if (error.code === "23505") {
    throw new ApiError(409, "A record with the same unique value already exists.");
  }

  if (error.code === "42501") {
    throw new ApiError(
      500,
      "Supabase permission denied. Verify you are using SUPABASE_SERVICE_ROLE_KEY and run the schema SQL grants section."
    );
  }

  throw new ApiError(500, `${fallbackMessage}${error.message ? `: ${error.message}` : ""}`);
}
