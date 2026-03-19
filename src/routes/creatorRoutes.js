import express from "express";
import { assertSupabaseNoError, supabase } from "../config/db.js";
import { resolveCreatorImageUrl } from "../config/s3.js";
import { authenticate } from "../middleware/auth.js";
import { parseHistoricalData, upsertCreatorAnalytics } from "../services/analyticsService.js";
import { ApiError, asyncHandler } from "../utils/http.js";
import {
  assertUuid,
  ensureStringField,
  normalizePlatform,
  supportedPlatforms
} from "../utils/validators.js";

const router = express.Router();

function canAccessCreator(user, creator) {
  return user.role === "admin" || creator.user_id === user.id;
}

async function fetchCreatorById(creatorId) {
  const { data: creator, error } = await supabase
    .from("creators")
    .select("*")
    .eq("id", creatorId)
    .maybeSingle();

  assertSupabaseNoError(error, "Failed to fetch creator");
  return creator || null;
}

router.post(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const name = ensureStringField(req.body.name, "Creator name", 120);
    const platform = normalizePlatform(req.body.platform);
    const username = ensureStringField(req.body.username, "Username", 120);
    const profileImageUrl = req.body.profile_image_url
      ? ensureStringField(req.body.profile_image_url, "Profile image URL", 500)
      : null;

    const { data: creator, error } = await supabase
      .from("creators")
      .insert({
        user_id: req.user.id,
        name,
        platform,
        username,
        profile_image_url: profileImageUrl
      })
      .select("*")
      .single();

    if (error?.code === "23505") {
      throw new ApiError(409, "Creator username already exists for this platform.");
    }
    assertSupabaseNoError(error, "Failed to create creator");

    await upsertCreatorAnalytics(creator.id);

    res.status(201).json({
      creator: {
        ...creator,
        profile_image_url: await resolveCreatorImageUrl(creator.profile_image_url)
      }
    });
  })
);

router.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    let creatorQuery = supabase.from("creators").select("*").order("created_at", { ascending: false });

    if (req.user.role !== "admin") {
      creatorQuery = creatorQuery.eq("user_id", req.user.id);
    }

    const { data: creators, error: creatorsError } = await creatorQuery;
    assertSupabaseNoError(creatorsError, "Failed to fetch creators");

    const creatorList = creators || [];
    const creatorIds = creatorList.map((item) => item.id);

    const analyticsByCreatorId = new Map();
    if (creatorIds.length > 0) {
      const { data: analyticsRows, error: analyticsError } = await supabase
        .from("analytics")
        .select("creator_id, followers, engagement_rate, last_updated")
        .in("creator_id", creatorIds);

      assertSupabaseNoError(analyticsError, "Failed to fetch analytics for creators");

      for (const row of analyticsRows || []) {
        analyticsByCreatorId.set(row.creator_id, row);
      }
    }

    const ownerByUserId = new Map();
    if (req.user.role === "admin") {
      const ownerIds = [...new Set(creatorList.map((item) => item.user_id))];
      if (ownerIds.length > 0) {
        const { data: owners, error: ownersError } = await supabase
          .from("users")
          .select("id, name")
          .in("id", ownerIds);

        assertSupabaseNoError(ownersError, "Failed to fetch creator owners");

        for (const owner of owners || []) {
          ownerByUserId.set(owner.id, owner.name);
        }
      }
    }

    const rows = await Promise.all(
      creatorList.map(async (creator) => {
        const analytics = analyticsByCreatorId.get(creator.id);
        return {
          ...creator,
          profile_image_url: await resolveCreatorImageUrl(creator.profile_image_url),
          owner_name: req.user.role === "admin" ? ownerByUserId.get(creator.user_id) || null : undefined,
          followers: analytics?.followers ?? null,
          engagement_rate: analytics?.engagement_rate ?? null,
          last_updated: analytics?.last_updated ?? null
        };
      })
    );

    res.json({ creators: rows, platforms: supportedPlatforms });
  })
);

router.get(
  "/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const creatorId = assertUuid(req.params.id, "Creator id");
    const creator = await fetchCreatorById(creatorId);

    if (!creator) {
      throw new ApiError(404, "Creator not found");
    }

    if (!canAccessCreator(req.user, creator)) {
      throw new ApiError(403, "Forbidden");
    }

    const { data: analyticsRow, error: analyticsError } = await supabase
      .from("analytics")
      .select("*")
      .eq("creator_id", creatorId)
      .maybeSingle();

    assertSupabaseNoError(analyticsError, "Failed to fetch creator analytics");

    const analytics = analyticsRow
      ? {
          ...analyticsRow,
          historical_data: parseHistoricalData(analyticsRow.historical_data)
        }
      : null;

    res.json({
      creator: {
        ...creator,
        profile_image_url: await resolveCreatorImageUrl(creator.profile_image_url)
      },
      analytics
    });
  })
);

router.put(
  "/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const creatorId = assertUuid(req.params.id, "Creator id");
    const creator = await fetchCreatorById(creatorId);

    if (!creator) {
      throw new ApiError(404, "Creator not found");
    }

    if (!canAccessCreator(req.user, creator)) {
      throw new ApiError(403, "Forbidden");
    }

    const name = req.body.name ? ensureStringField(req.body.name, "Creator name", 120) : creator.name;
    const platform = req.body.platform ? normalizePlatform(req.body.platform) : creator.platform;
    const username = req.body.username
      ? ensureStringField(req.body.username, "Username", 120)
      : creator.username;

    let profileImageUrl = creator.profile_image_url;
    if (Object.prototype.hasOwnProperty.call(req.body, "profile_image_url")) {
      profileImageUrl = req.body.profile_image_url
        ? ensureStringField(req.body.profile_image_url, "Profile image URL", 500)
        : null;
    }

    const { data: updated, error: updateError } = await supabase
      .from("creators")
      .update({
        name,
        platform,
        username,
        profile_image_url: profileImageUrl
      })
      .eq("id", creatorId)
      .select("*")
      .single();

    if (updateError?.code === "23505") {
      throw new ApiError(409, "Creator username already exists for this platform.");
    }
    assertSupabaseNoError(updateError, "Failed to update creator");

    res.json({
      creator: {
        ...updated,
        profile_image_url: await resolveCreatorImageUrl(updated.profile_image_url)
      }
    });
  })
);

router.delete(
  "/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const creatorId = assertUuid(req.params.id, "Creator id");
    const creator = await fetchCreatorById(creatorId);

    if (!creator) {
      throw new ApiError(404, "Creator not found");
    }

    if (!canAccessCreator(req.user, creator)) {
      throw new ApiError(403, "Forbidden");
    }

    const { error } = await supabase.from("creators").delete().eq("id", creatorId);
    assertSupabaseNoError(error, "Failed to delete creator");

    res.json({ message: "Creator deleted successfully" });
  })
);

export default router;
