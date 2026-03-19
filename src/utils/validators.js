import { ApiError } from "./http.js";

const PLATFORMS = ["Instagram", "YouTube", "X"];

export function ensureStringField(value, fieldName, maxLength = 255) {
  if (typeof value !== "string" || !value.trim()) {
    throw new ApiError(400, `${fieldName} is required.`);
  }

  const trimmed = value.trim();

  if (trimmed.length > maxLength) {
    throw new ApiError(400, `${fieldName} must be ${maxLength} characters or fewer.`);
  }

  return trimmed;
}

export function normalizePlatform(value) {
  const normalized = ensureStringField(value, "Platform");

  const match = PLATFORMS.find((platform) => platform.toLowerCase() === normalized.toLowerCase());

  if (!match) {
    throw new ApiError(400, `Platform must be one of: ${PLATFORMS.join(", ")}.`);
  }

  return match;
}

export function assertUuid(idValue, fieldName = "id") {
  const value = ensureStringField(idValue, fieldName, 100);
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(value)) {
    throw new ApiError(400, `${fieldName} must be a valid UUID.`);
  }

  return value;
}

export const supportedPlatforms = PLATFORMS;
