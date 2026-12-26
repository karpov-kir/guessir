import { systemClock } from "#src/infra/systemClock.js";
import type { Clock } from "#src/shared/Clock.js";

/**
 * How many times faster than real time the stepping clock runs. At 20, the server's 30-second
 * watch limit lasts 1.5 real seconds, so a slow ping on a busy machine does not read as a lost
 * database.
 */
const speedUp = 20;

/** Scales elapsed time and timers together, including overlapping waits. */
export function steppingClock(): Clock {
  const start = performance.now();

  return {
    now: () => (performance.now() - start) * speedUp,
    sleep: (ms, options) => systemClock.sleep(ms / speedUp, options),
  };
}
