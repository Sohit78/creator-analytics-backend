import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "./env.js";

const hasS3Config =
  Boolean(env.aws.accessKeyId) &&
  Boolean(env.aws.secretAccessKey) &&
  Boolean(env.aws.region) &&
  Boolean(env.aws.bucket);

export const s3Client = hasS3Config
  ? new S3Client({
      region: env.aws.region,
      credentials: {
        accessKeyId: env.aws.accessKeyId,
        secretAccessKey: env.aws.secretAccessKey
      }
    })
  : null;

export async function uploadBufferToS3({ key, contentType, body }) {
  if (!s3Client) {
    throw new Error("S3 is not configured. Please set AWS_* environment variables.");
  }

  await s3Client.send(
    new PutObjectCommand({
      Bucket: env.aws.bucket,
      Key: key,
      Body: body,
      ContentType: contentType
    })
  );

  return `https://${env.aws.bucket}.s3.${env.aws.region}.amazonaws.com/${key}`;
}

function parseS3Key(input) {
  if (!input || typeof input !== "string") {
    return null;
  }

  const normalized = input.trim();
  if (!normalized) {
    return null;
  }

  try {
    if (normalized.startsWith("http://") || normalized.startsWith("https://")) {
      const url = new URL(normalized);
      const keyFromPath = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
      return keyFromPath || null;
    }
  } catch {
    // Fall through to raw key handling.
  }

  return normalized.replace(/^\/+/, "") || null;
}

export async function resolveCreatorImageUrl(imageValue, expiresIn = 3600) {
  if (!imageValue) {
    return null;
  }

  const key = parseS3Key(imageValue);
  if (!key || !s3Client) {
    return imageValue;
  }

  try {
    return await getSignedUrl(
      s3Client,
      new GetObjectCommand({
        Bucket: env.aws.bucket,
        Key: key
      }),
      { expiresIn }
    );
  } catch {
    return imageValue;
  }
}
