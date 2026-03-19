import express from "express";
import { assertSupabaseNoError, supabase } from "../config/db.js";
import { resolveCreatorImageUrl } from "../config/s3.js";
import { authenticate } from "../middleware/auth.js";
import { parseHistoricalData, upsertCreatorAnalytics } from "../services/analyticsService.js";
import { ApiError, asyncHandler } from "../utils/http.js";
import { assertUuid } from "../utils/validators.js";

const router = express.Router();

function toNumber(value) {
  if (value === null || value === undefined) {
    return 0;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function getAccessibleCreator(reqUser, creatorId) {
  const { data: creator, error } = await supabase
    .from("creators")
    .select("*")
    .eq("id", creatorId)
    .maybeSingle();

  assertSupabaseNoError(error, "Failed to fetch creator");

  if (!creator) {
    throw new ApiError(404, "Creator not found");
  }

  if (reqUser.role !== "admin" && creator.user_id !== reqUser.id) {
    throw new ApiError(403, "Forbidden");
  }

  return creator;
}

router.get(
  "/dashboard",
  authenticate,
  asyncHandler(async (req, res) => {
    let creatorQuery = supabase.from("creators").select("id, name, platform, user_id");
    if (req.user.role !== "admin") {
      creatorQuery = creatorQuery.eq("user_id", req.user.id);
    }

    const { data: creators, error: creatorsError } = await creatorQuery;
    assertSupabaseNoError(creatorsError, "Failed to fetch creators for dashboard");

    const creatorList = creators || [];
    const creatorIds = creatorList.map((item) => item.id);

    const analyticsByCreatorId = new Map();
    if (creatorIds.length > 0) {
      const { data: analyticsRows, error: analyticsError } = await supabase
        .from("analytics")
        .select("creator_id, followers, engagement_rate, historical_data")
        .in("creator_id", creatorIds);

      assertSupabaseNoError(analyticsError, "Failed to fetch dashboard analytics");

      for (const row of analyticsRows || []) {
        analyticsByCreatorId.set(row.creator_id, row);
      }
    }

    const creatorAnalytics = creatorList.map((creator) => {
      const analytics = analyticsByCreatorId.get(creator.id);
      return {
        id: creator.id,
        name: creator.name,
        platform: creator.platform,
        followers: analytics?.followers ?? 0,
        engagement_rate: analytics?.engagement_rate ?? 0,
        historical_data: analytics?.historical_data ?? []
      };
    });

    const totalCreators = creatorAnalytics.length;
    const totalFollowers = creatorAnalytics.reduce((sum, item) => sum + toNumber(item.followers), 0);
    const averageEngagementRate =
      totalCreators === 0
        ? 0
        : Number(
            (
              creatorAnalytics.reduce((sum, item) => sum + toNumber(item.engagement_rate), 0) / totalCreators
            ).toFixed(2)
          );

    const engagementComparison = creatorAnalytics.map((item) => ({
      creatorId: item.id,
      creatorName: item.name,
      platform: item.platform,
      engagementRate: toNumber(item.engagement_rate)
    }));

    const growthMap = new Map();

    for (const creator of creatorAnalytics) {
      const points = parseHistoricalData(creator.historical_data);
      for (const point of points) {
        const existing = growthMap.get(point.date) || { date: point.date, followers: 0, count: 0 };
        existing.followers += toNumber(point.followers);
        existing.count += 1;
        growthMap.set(point.date, existing);
      }
    }

    const followersGrowth = [...growthMap.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((point) => ({
        date: point.date,
        followers: point.followers,
        averageFollowers: point.count ? Math.round(point.followers / point.count) : 0
      }));

    res.json({
      totals: {
        totalCreators,
        totalFollowers,
        averageEngagementRate
      },
      charts: {
        followersGrowth,
        engagementComparison
      }
    });
  })
);

router.get(
  "/creator/:creatorId",
  authenticate,
  asyncHandler(async (req, res) => {
    const creatorId = assertUuid(req.params.creatorId, "Creator id");
    const creator = await getAccessibleCreator(req.user, creatorId);

    const { data: analytics, error } = await supabase
      .from("analytics")
      .select("*")
      .eq("creator_id", creatorId)
      .maybeSingle();

    assertSupabaseNoError(error, "Failed to fetch creator analytics");

    const creatorWithImage = {
      ...creator,
      profile_image_url: await resolveCreatorImageUrl(creator.profile_image_url)
    };

    if (!analytics) {
      return res.json({ creator: creatorWithImage, analytics: null });
    }

    res.json({
      creator: creatorWithImage,
      analytics: {
        ...analytics,
        followers: toNumber(analytics.followers),
        engagement_rate: toNumber(analytics.engagement_rate),
        avg_likes: toNumber(analytics.avg_likes),
        avg_comments: toNumber(analytics.avg_comments),
        historical_data: parseHistoricalData(analytics.historical_data)
      }
    });
  })
);

router.post(
  "/refresh/:creatorId",
  authenticate,
  asyncHandler(async (req, res) => {
    const creatorId = assertUuid(req.params.creatorId, "Creator id");
    await getAccessibleCreator(req.user, creatorId);

    const payload = await upsertCreatorAnalytics(creatorId);

    res.json({
      message: "Analytics refreshed successfully",
      analytics: payload
    });
  })
);

export default router;
