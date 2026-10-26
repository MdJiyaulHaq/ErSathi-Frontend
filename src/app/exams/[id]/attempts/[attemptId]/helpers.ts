export const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export function formatClock(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

/** First human-readable message out of a DRF error body. */
export function firstError(body: unknown): string {
  if (body && typeof body === "object") {
    for (const v of Object.values(body)) {
      const m = Array.isArray(v) ? v[0] : v;
      if (typeof m === "string") return m;
    }
  }
  return "Something went wrong.";
}

/** Accumulate seconds spent on a slot into `times`; `since` holds the
 *  last timestamp. Event-handler bookkeeping — impure by design. */
export function accrueSlotTime(
  times: Map<number, number>,
  since: { current: number },
  slot: number | undefined
) {
  if (slot === undefined) return;
  const now = Date.now();
  if (since.current > 0) {
    times.set(slot, (times.get(slot) ?? 0) + (now - since.current) / 1000);
  }
  since.current = now;
}
