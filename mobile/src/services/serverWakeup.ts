import axios from "axios";

import { API_URL } from "../constants/config";

// ==========================================
// SERVER CONFIGURATION
// ==========================================

const SERVER_URL = API_URL.replace(
  /\/api\/?$/,
  ""
);

const MAX_WAIT_MS = 90000;

const RETRY_INTERVAL_MS = 5000;

const REQUEST_TIMEOUT_MS = 8000;

// ==========================================
// RETRYABLE ERRORS
// ==========================================

function canRetry(error: unknown) {
  if (!axios.isAxiosError(error)) {
    return false;
  }

  // Network error or request timeout

  if (!error.response) {
    return !axios.isCancel(error);
  }

  return [
    408,
    502,
    503,
    504,
  ].includes(error.response.status);
}

// ==========================================
// CANCELLABLE DELAY
// ==========================================

function wait(
  milliseconds: number,
  signal: AbortSignal
) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("Request cancelled"));
      return;
    }

    function cancel() {
      clearTimeout(timer);

      signal.removeEventListener(
        "abort",
        cancel
      );

      reject(new Error("Request cancelled"));
    }

    const timer = setTimeout(() => {
      signal.removeEventListener(
        "abort",
        cancel
      );

      resolve();
    }, milliseconds);

    signal.addEventListener(
      "abort",
      cancel,
      { once: true }
    );
  });
}

// ==========================================
// CHECK SERVER AVAILABILITY
// ==========================================

export async function waitForServer(
  signal: AbortSignal,

  onStatus: (message: string) => void
): Promise<void> {
  const startedAt = Date.now();

  let attempt = 0;

  while (!signal.aborted) {
    const elapsed = Date.now() - startedAt;

    const remaining = MAX_WAIT_MS - elapsed;

    if (remaining <= 0) {
      break;
    }

    attempt++;

    if (elapsed < 10000) {
      onStatus("Connecting to SyncFleet...");
    } else if (elapsed < 40000) {
      onStatus("Waiting for the server...");
    } else {
      onStatus(
        "Still connecting. Thanks for waiting..."
      );
    }

    try {
      if (__DEV__) {
        console.log(
          `[SERVER] Connection attempt ${attempt}`
        );
      }

      const response = await axios.get(
        SERVER_URL,
        {
          signal,

          timeout: Math.min(
            REQUEST_TIMEOUT_MS,
            remaining
          ),

          headers: {
            "Cache-Control": "no-cache",
          },
        }
      );

      if (signal.aborted) {
        throw new Error("Request cancelled");
      }

      // Confirm actual SyncFleet backend response

      if (
        response.status === 200 &&
        typeof response.data === "string" &&
        response.data.includes(
          "SyncFleet Backend is running"
        )
      ) {
        if (__DEV__) {
          console.log(
            "✅ SyncFleet server ready",
            `${Date.now() - startedAt} ms`
          );
        }

        return;
      }

      // Unexpected response, e.g. hosting loading page

    } catch (error: unknown) {
      if (signal.aborted) {
        throw error;
      }

      if (__DEV__) {
        console.log(
          "[SERVER] Connection failed:",
          axios.isAxiosError(error)
            ? error.response?.status ||
              error.code
            : "Unknown error"
        );
      }

      if (!canRetry(error)) {
        throw error;
      }
    }

    const timeLeft =
      MAX_WAIT_MS - (Date.now() - startedAt);

    if (timeLeft <= 0) {
      break;
    }

    await wait(
      Math.min(RETRY_INTERVAL_MS, timeLeft),
      signal
    );
  }

  if (signal.aborted) {
    throw new Error("Request cancelled");
  }

  throw new Error(
    "Unable to reach SyncFleet. Check your internet connection and try again."
  );
}