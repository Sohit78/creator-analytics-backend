import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { assertSupabaseNoError, supabase } from "../config/db.js";
import { authenticate } from "../middleware/auth.js";
import { ApiError, asyncHandler } from "../utils/http.js";
import { ensureStringField } from "../utils/validators.js";

const router = express.Router();

function issueToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      role: user.role
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );
}

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const name = ensureStringField(req.body.name, "Name", 120);
    const email = ensureStringField(req.body.email, "Email", 190).toLowerCase();
    const password = ensureStringField(req.body.password, "Password", 120);

    if (password.length < 8) {
      throw new ApiError(400, "Password must be at least 8 characters.");
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const { data: user, error } = await supabase
      .from("users")
      .insert({
        name,
        email,
        password_hash: passwordHash,
        role: "user",
        is_disabled: false
      })
      .select("id, name, email, role, created_at")
      .single();

    if (error?.code === "23505") {
      throw new ApiError(409, "Email already exists.");
    }
    assertSupabaseNoError(error, "Failed to register user");

    const token = issueToken(user);

    res.status(201).json({ token, user });
  })
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const email = ensureStringField(req.body.email, "Email", 190).toLowerCase();
    const password = ensureStringField(req.body.password, "Password", 120);

    const { data: user, error } = await supabase
      .from("users")
      .select("id, name, email, password_hash, role, is_disabled, created_at")
      .eq("email", email)
      .maybeSingle();

    assertSupabaseNoError(error, "Failed to fetch user");

    if (!user) {
      throw new ApiError(401, "Invalid credentials.");
    }

    if (user.is_disabled) {
      throw new ApiError(403, "Your account has been disabled.");
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      throw new ApiError(401, "Invalid credentials.");
    }

    const token = issueToken(user);

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        created_at: user.created_at
      }
    });
  })
);

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user });
  })
);

router.post(
  "/logout",
  authenticate,
  asyncHandler(async (_req, res) => {
    res.json({ message: "Logged out successfully" });
  })
);

export default router;
