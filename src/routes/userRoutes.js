import express from "express";
import { assertSupabaseNoError, supabase } from "../config/db.js";
import { authorize, authenticate } from "../middleware/auth.js";
import { asyncHandler } from "../utils/http.js";
import { assertUuid } from "../utils/validators.js";

const router = express.Router();

router.get(
  "/",
  authenticate,
  authorize("admin"),
  asyncHandler(async (_req, res) => {
    const { data: users, error } = await supabase
      .from("users")
      .select("id, name, email, role, is_disabled, created_at")
      .order("created_at", { ascending: false });

    assertSupabaseNoError(error, "Failed to fetch users");
    res.json({ users: users || [] });
  })
);

router.patch(
  "/:id/disable",
  authenticate,
  authorize("admin"),
  asyncHandler(async (req, res) => {
    const userId = assertUuid(req.params.id, "User id");

    const { error } = await supabase
      .from("users")
      .update({ is_disabled: true })
      .eq("id", userId);

    assertSupabaseNoError(error, "Failed to disable user");

    res.json({ message: "User disabled successfully" });
  })
);

export default router;
