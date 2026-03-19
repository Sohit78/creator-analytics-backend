import { supabase, assertSupabaseNoError } from "../config/db.js";

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min, max, precision = 2) {
  const value = Math.random() * (max - min) + min;
  return Number(value.toFixed(precision));
}

function generateHistoricalData(baseFollowers, baseEngagement) {
  const points = [];
  const now = new Date();

  for (let i = 13; i >= 0; i -= 1) {
    const pointDate = new Date(now);
    pointDate.setDate(now.getDate() - i);

    const drift = 1 + randomFloat(-0.05, 0.05, 4);
    const followers = Math.max(1000, Math.round(baseFollowers * drift));
    const engagementRate = Math.max(0.5, randomFloat(baseEngagement - 0.8, baseEngagement + 0.8));

    points.push({
      date: pointDate.toISOString().split("T")[0],
      followers,
      engagementRate
    });
  }

  return points;
}

export function generateAnalyticsPayload() {
  const followers = randomInt(5000, 500000);
  const engagementRate = randomFloat(1, 10);
  const avgLikes = Math.round(followers * (engagementRate / 100) * randomFloat(0.08, 0.25, 3));
  const avgComments = Math.round(avgLikes * randomFloat(0.05, 0.2, 3));
  const historicalData = generateHistoricalData(followers, engagementRate);

  return {
    followers,
    engagementRate,
    avgLikes,
    avgComments,
    historicalData
  };
}

export async function upsertCreatorAnalytics(creatorId) {
  const payload = generateAnalyticsPayload();

  const { error } = await supabase.from("analytics").upsert(
    {
      creator_id: creatorId,
      followers: payload.followers,
      engagement_rate: payload.engagementRate,
      avg_likes: payload.avgLikes,
      avg_comments: payload.avgComments,
      historical_data: payload.historicalData,
      last_updated: new Date().toISOString()
    },
    {
      onConflict: "creator_id"
    }
  );

  assertSupabaseNoError(error, "Failed to upsert creator analytics");

  return payload;
}

export function parseHistoricalData(raw) {
  if (!raw) {
    return [];
  }

  try {
    if (typeof raw === "string") {
      return JSON.parse(raw);
    }

    return raw;
  } catch {
    return [];
  }
}
