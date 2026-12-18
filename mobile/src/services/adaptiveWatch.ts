// ==========================================
// ADAPTIVE GPS WATCHER
// ==========================================

type Subscription = {
  remove(): void;
};

type StartWatcher = (
  interval: number
) => Promise<Subscription>;

export type GPSInterval =
  | 1500
  | 3000
  | 4500;

// ==========================================
// CREATE ADAPTIVE WATCHER
// ==========================================

export function adaptiveWatch(
  start: StartWatcher
) {
  let current: Subscription | undefined;

  let actual = 0;

  let wanted = 1500;

  let stopped = false;

  let changing = false;

  // ==========================================
  // APPLY GPS INTERVAL
  // ==========================================

  async function apply() {
    if (changing || stopped) return;

    changing = true;

    try {
      while (
        !stopped &&
        actual !== wanted
      ) {
        const target = wanted;

        let next: Subscription;

        try {
          // Start replacement watcher first

          next = await start(target);
        } catch (error) {
          if (stopped) return;

          // Initial startup failure

          if (!current) {
            throw error;
          }

          // A newer interval was requested

          if (target !== wanted) {
            continue;
          }

          // Keep existing watcher if replacement fails

          if (__DEV__) {
            console.warn(
              "GPS interval change failed",
              error
            );
          }

          return;
        }

        // Cancel outdated watcher

        if (
          stopped ||
          target !== wanted
        ) {
          next.remove();

          continue;
        }

        const old = current;

        current = next;

        actual = target;

        // Remove previous watcher

        old?.remove();

        if (__DEV__) {
          console.log(
            "📡 GPS requested interval:",
            target,
            "ms"
          );
        }
      }
    } finally {
      changing = false;
    }
  }

  // ==========================================
  // REQUEST INTERVAL CHANGE
  // ==========================================

  function setIntervalMs(
    ms: GPSInterval
  ) {
    if (stopped) return;

    wanted = ms;

    if (wanted !== actual) {
      void apply().catch(console.error);
    }
  }

  // ==========================================
  // CLEANUP
  // ==========================================

  function remove() {
    stopped = true;

    current?.remove();

    current = undefined;
  }

  return {
    ready: apply(),

    setIntervalMs,

    remove,
  };
}