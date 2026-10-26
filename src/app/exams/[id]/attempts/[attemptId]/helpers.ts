export function formatClock(total: number): string {
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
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
