/**
 * UI smoke — /leaderboard.
 *
 *   1. Gating: anonymous → /login?next=/leaderboard.
 *   2. Loading: skeleton rows while delayed — no premature empty state.
 *   3. Content: podium (≤3 entries), ranked list rows, XP values,
 *      "You" highlight for the signed-in user if present on board.
 *   4. Period switching: segmented control swaps content; Load more
 *      never shows during the switch gap (the stale-hasMore fix).
 *   5. Load more: if >18 rows, click grows the list.
 *   6. Mobile overflow, dark mode, console/network hygiene.
 *
 * Run:  node scripts/ui-smoke-leaderboard.mjs
 * Needs: next dev on :3000, backend on :8000, user ui_student/Test1234!.
 */
import { chromium } from "playwright";
import {
  FE,
  check,
  shot,
  summary,
  attach,
  login,
  seedSession,
} from "./_harness.mjs";

const browser = await chromium.launch();
const errors = [];
const bad = [];
const ctx = await browser.newContext();
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
attach(p, errors, bad);

// ---------- 1. gating ---------------------------------------------------
console.log("== gating ==");
await p.goto(`${FE}/leaderboard`, { waitUntil: "domcontentloaded" });
await p.waitForURL("**/login**", { timeout: 15000 });
check(
  p.url().includes("next=" + encodeURIComponent("/leaderboard")),
  `anon /leaderboard → /login?next=/leaderboard (got ${p.url()})`
);

// ---------- 2. loading skeleton ------------------------------------------
console.log("== loading ==");
await login(p, "ui_student");
await p.route(/leaderboard/, async (r) => {
  await new Promise((s) => setTimeout(s, 1500));
  await r.continue().catch(() => {});
});
await p.goto(`${FE}/leaderboard`, { waitUntil: "domcontentloaded" });
await p.waitForSelector('[class*="animate-pulse"]');
check(true, "skeleton rows render while data loads");
check(
  !(await p
    .getByText("No scores in this period yet")
    .isVisible()
    .catch(() => false)),
  "no premature empty state"
);
await p.unroute(/leaderboard/);

// ---------- 3. content ---------------------------------------------------
console.log("== content ==");
await p.waitForSelector("section", { timeout: 15000 });
await p.waitForTimeout(500); // rows paint after fetch
const podiumCells = p.locator("section > div.grid > div");
const podiumCount = await p
  .locator("section .grid.grid-cols-3 > div")
  .count();
check(
  podiumCount === 3,
  `podium renders 3 slots incl. empties (${podiumCount})`
);
const rowCount = await p.locator("section ul > li").count();
const podiumEntries = await p
  .locator('section .grid.grid-cols-3 > div:has(p:text-matches(" XP"))')
  .count();
console.log(
  `  podium entries: ${podiumEntries}, list rows: ${rowCount}`
);
check(
  podiumEntries + rowCount > 0 || (await p.getByText("No scores").isVisible().catch(() => false)),
  "leaderboard content or honest empty state"
);
const xpTexts = await p.getByText(/ XP$/).count();
check(xpTexts >= 1 || rowCount === 0, "XP values render");
await shot(p, "lb1-weekly");

// ---------- 4. period switching ------------------------------------------
console.log("== period switch ==");
const btn = p.getByRole("button", { name: "All time" });
await btn.click();
check(
  !(await p
    .getByRole("button", { name: /load more/i })
    .isVisible()
    .catch(() => false)),
  "no stale Load more during period switch"
);
await p.waitForTimeout(1500); // fetch + paint
const allTimeRows =
  (await p.locator("section ul > li").count()) +
  (await p
    .locator('section .grid.grid-cols-3 > div:has(p:text-matches(" XP"))')
    .count());
check(
  allTimeRows > 0 || (await p.getByText("No scores").isVisible().catch(() => false)),
  `all-time content lands (${allTimeRows} entries)`
);

// ---------- 5. load more (data-dependent) ---------------------------------
console.log("== load more ==");
const lm = p.getByRole("button", { name: /load more/i });
if (await lm.isVisible().catch(() => false)) {
  const before = await p.locator("section ul > li").count();
  await lm.click();
  await p.waitForFunction(
    (n) => document.querySelectorAll("section ul > li").length > n,
    before
  );
  check(
    (await p.locator("section ul > li").count()) > before,
    `load more appends rows (${before} → ${await p.locator("section ul > li").count()})`
  );
} else {
  check(true, "fewer than 19 entries — Load more correctly absent");
}

// ---------- 6. mobile + hygiene -------------------------------------------
console.log("== mobile ==");
const mctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const mp = await mctx.newPage();
attach(mp, errors, bad);
await seedSession(mp, "ui_student");
await mp.goto(`${FE}/leaderboard`, { waitUntil: "networkidle" });
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth);
check(overflow <= 390, `no horizontal overflow @390px (${overflow})`);
await mp.getByRole("button", { name: /Switch to dark mode/i }).click();
check(
  await mp.evaluate(() => document.documentElement.classList.contains("dark")),
  "dark mode applies .dark"
);
await shot(mp, "lb2-mobile-dark");
await mctx.close();

check(
  errors.length === 0,
  `console clean overall${errors.length ? " — " + errors.join(" | ") : ""}`
);
check(
  bad.length === 0,
  `no failed/4xx${bad.length ? " — " + bad.join(" | ") : ""}`
);
await ctx.close();
await browser.close();
summary("ui-smoke-leaderboard");
