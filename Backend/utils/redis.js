import "dotenv/config";

import Redis from "ioredis";

if (!process.env.REDIS_URL) {
  throw new Error("REDIS_URL is missing");
}

const redis = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: 5,

  enableReadyCheck: true,

  connectTimeout: 10000,

  retryStrategy(times) {
    return Math.min(times * 200, 3000);
  },
});

redis.on("ready", () => {
  console.log("✅ Redis ready");
});

redis.on("error", (error) => {
  console.error("❌ Redis error:", error.message);
});

redis.on("reconnecting", () => {
  console.log("🔄 Redis reconnecting");
});

export default redis;