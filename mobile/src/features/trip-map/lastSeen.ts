// ==========================================
// FORMAT LAST SEEN TIME
// ==========================================

export function formatLastSeen(
  timestamp?: number,
  now = Date.now()
): string {
  if (!timestamp) {
    return "Last seen unknown";
  }

  const difference = Math.max(
    0,
    now - timestamp
  );

  const seconds = Math.floor(
    difference / 1000
  );

  if (seconds < 10) {
    return "Just now";
  }

  if (seconds < 60) {
    return seconds + " sec ago";
  }

  const minutes = Math.floor(
    seconds / 60
  );

  if (minutes < 60) {
    return minutes + " min ago";
  }

  const hours = Math.floor(
    minutes / 60
  );

  if (hours < 24) {
    return hours + " hr ago";
  }

  const days = Math.floor(hours / 24);

  return days + " day(s) ago";
}