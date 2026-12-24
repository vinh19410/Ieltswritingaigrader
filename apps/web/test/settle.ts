/** How many turns of the event loop in a row must find nothing queued. */
const QUIET_TURNS = 20;
const DEADLINE_MS = 10_000;

/**
 * Waits until the app has nothing left to do, however slow the machine is: a fixed time
 * may end between two steps of a redirect. React queues its work with `setImmediate`. The
 * steps between two renders (promises, timers of 0 ms) take a turn or two each, so a row
 * of turns without queued work means that nothing more is coming.
 */
export async function settle(): Promise<void> {
  // Not `Date`, which some tests replace.
  const deadline = performance.now() + DEADLINE_MS;
  for (let quietTurns = 0; quietTurns < QUIET_TURNS;) {
    if (performance.now() > deadline) throw new Error(`the app was still busy after ${DEADLINE_MS} ms`);
    await new Promise((resolve) => setTimeout(resolve, 1));
    quietTurns = process.getActiveResourcesInfo().includes("Immediate") ? 0 : quietTurns + 1;
  }
}
