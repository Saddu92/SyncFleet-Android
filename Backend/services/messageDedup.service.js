// ==========================================
// MESSAGE DEDUPLICATION
// ==========================================

const SAVE_MESSAGE_SCRIPT = `
  local old = redis.call("GET", KEYS[1])

  if old then
    return {0, old}
  end

  redis.call("RPUSH", KEYS[2], ARGV[1])

  if tonumber(ARGV[2]) > 0 then
    redis.call(
      "LTRIM",
      KEYS[2],
      -tonumber(ARGV[2]),
      -1
    )
  end

  if tonumber(ARGV[3]) > 0 then
    redis.call(
      "EXPIRE",
      KEYS[2],
      ARGV[3]
    )
  end

  if tonumber(ARGV[4]) > 0 then
    redis.call(
      "SET",
      KEYS[3],
      "1",
      "EX",
      ARGV[4]
    )
  end

  redis.call(
    "SET",
    KEYS[1],
    ARGV[1],
    "EX",
    1800
  )

  return {1, ARGV[1]}
`;

// ==========================================
// VALIDATE CLIENT MESSAGE ID
// ==========================================

export function validMessageId(id) {
  return (
    typeof id === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      id
    )
  );
}

// ==========================================
// SAVE MESSAGE ONCE
// ==========================================

export async function saveMessageOnce(
  redis,
  {
    roomCode,
    userId,
    clientMessageId,
    message,
    historyLimit = 100,
    chatTTL = 1800,
    voiceTTL = 0,
  }
) {
  if (!validMessageId(clientMessageId)) {
    throw new Error("Invalid client message ID");
  }

  const dedupKey =
    `room:${roomCode}:dedup:${userId}:${clientMessageId}`;

  const chatKey =
    `room:${roomCode}:chat:messages`;

  const voiceKey =
    `room:${roomCode}:voice:${message.voiceId ?? "none"}`;

  const result = await redis.eval(
    SAVE_MESSAGE_SCRIPT,

    3,

    dedupKey,
    chatKey,
    voiceKey,

    JSON.stringify(message),
    historyLimit,
    chatTTL,
    voiceTTL
  );

  return {
    created: Number(result[0]) === 1,

    message: JSON.parse(result[1]),
  };
}