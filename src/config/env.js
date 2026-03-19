import dotenv from "dotenv";

dotenv.config();

const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "JWT_SECRET"];

for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Missing required env var: ${key}`);
  }
}

function parseJwtPayload(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return null;
    }

    const payload = Buffer.from(parts[1], "base64url").toString("utf8");
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (supabaseKey.startsWith("eyJ")) {
  const payload = parseJwtPayload(supabaseKey);
  if (payload?.role && payload.role !== "service_role") {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not a service role key. Use the Service Role key from Supabase project settings."
    );
  }
}

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  supabase: {
    url: process.env.SUPABASE_URL,
    serviceRoleKey: supabaseKey
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || "7d"
  },
  aws: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
    region: process.env.AWS_REGION || "",
    bucket: process.env.AWS_S3_BUCKET || ""
  }
};
