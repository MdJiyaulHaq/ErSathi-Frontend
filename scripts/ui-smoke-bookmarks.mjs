/**
 * UI smoke — /bookmarks.
 *
 *   1. Gating: anonymous → /login?next=/bookmarks.
 *   2. Empty state: "Nothing saved yet" + Go-to-practice link.
 *   3. Seeded items: question bookmark renders label/context/date,
 *      deep-links to /practice?question=<id>, studymaterial bookmark
 *      gets the warning tile (proves the model-name fix) and
 *      "Study material" label (proves MODEL_LABEL).
 *   4. Remove: trash → row gone; repeated until empty state returns.
 *   5. Slow network: skeleton rows, no premature empty state.
 *   6. Mobile overflow, dark mode, console/network hygiene.
 *
 * Run:  node scripts/ui-smoke-bookmarks.mjs
 * Needs: next dev on :3000, backend on :8000, user ui_student/Test1234!.
 */
import { chromium } from "playwright";
import {
  FE,
  BE,
  check,
  shot,
  summary,
  attach,
  login,
  apiLogin,
  apiGet,
  seedSession,
} from "./_harness.mjs";

const browser = await chromium.launch();
const errors = [];
const bad = [];

// Seed bookmarks for ui_student via the API.
const access = await apiLogin("ui_student");
const post = async (body) => {
  const r = await fetch(`${BE}/api/v1/bookmarks/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${access}`,
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`bookmark POST ${r.status}`);
  return r.json();
};
const q = await apiGet(access, "/questions/?page_size=1");
const m = await apiGet(access, "/study-materials/?page_size=1");
const questionId = q.results?.[0]?.id;
const materialId = m?.results?.[0]?.id;
check(!!questionId, `fixture question exists (id=${questionId})`);
await post({ question: questionId });
let materialSeed = null;
if (materialId) materialSeed = await post({ study_material: materialId });
console.log(
  `  seeded: question=${questionId}` +
    (materialSeed ? ` material=${materialId}` : " (no materials to seed)")
);

const ctx = await browser.newContext();
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
attach(p, errors, bad);

// ---------- 1. gating ---------------------------------------------------
console.log("== gating ==");
await p.goto(`${FE}/bookmarks`, { waitUntil: "domcontentloaded" });
await p.waitForURL("**/login**", { timeout: 15000 });
check(
  p.url().includes("next=" + encodeURIComponent("/bookmarks")),
  `anon /bookmarks → /login?next=/bookmarks (got ${p.url()})`
);

// ---------- 2-3. list ---------------------------------------------------
console.log("== list ==");
await login(p, "ui_student");
await p.goto(`${FE}/bookmarks`, { waitUntil: "networkidle" });
await p.waitForSelector("text=saved");
await shot(p, "bm1-list");

const rows = p.locator("section ul > li");
const rowCount = await rows.count();
check(rowCount >= 1, `bookmark rows render (${rowCount})`);

// Question row: label, context, date, deep-link
const qRow = rows.filter({ has: p.locator('a[href*="/practice?question="]') });
check((await qRow.count()) === 1, "question row deep-links into practice");
check(
  (await qRow.locator("a").getAttribute("href")).includes(
    `question=${questionId}`
  ),
  "link carries the question id"
);

// studymaterial row: warning tile + spaced label (the model-name fix)
if (materialSeed) {
  const mRow = rows.filter({ hasText: /study material/i });
  check((await mRow.count()) === 1, "'Study material' label (not 'studymaterial')");
  check(
    (await mRow.locator("span.bg-warning-soft").count()) === 1,
    "studymaterial row uses the warning tile (MODEL_TILE fix)"
  );
  check(
    (await mRow.locator('a[href="/materials"]').count()) === 1,
    "material row links to /materials"
  );
} else {
  check(true, "no materials in fixtures — studymaterial checks skipped");
}

// ---------- 4. remove ---------------------------------------------------
console.log("== remove ==");
const before = await rows.count();
await rows
  .filter({ has: p.locator('a[href*="/practice?question="]') })
  .getByRole("button", { name: "Remove bookmark" })
  .click();
await p.waitForFunction(
  (n) => document.querySelectorAll("section ul > li").length < n,
  before
);
check(true, "trash removes the row");

if (materialSeed) {
  await rows.getByRole("button", { name: "Remove bookmark" }).click();
  await p.waitForSelector("text=Nothing saved yet");
  check(true, "removing the last bookmark → empty state");
  check(
    await p.getByRole("link", { name: "Go to practice" }).isVisible(),
    "empty state offers Go to practice"
  );
}

// ---------- 5. slow network ---------------------------------------------
console.log("== slow network ==");
await p.route(/\/bookmarks\//, async (r) => {
  await new Promise((s) => setTimeout(s, 1500));
  await r.continue().catch(() => {});
});
await p.reload({ waitUntil: "domcontentloaded" });
await p.waitForSelector('[class*="animate-pulse"]');
check(true, "skeleton rows render while data loads");
check(
  !(await p.getByText("Nothing saved yet").isVisible().catch(() => false)),
  "no premature empty state"
);
await p.unroute(/\/bookmarks\//);
await p.waitForSelector("text=Nothing saved yet");
check(true, "empty state lands after fetch resolves");

// ---------- 6. mobile + hygiene ------------------------------------------
console.log("== mobile ==");
const mctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
});
const mp = await mctx.newPage();
attach(mp, errors, bad);
await seedSession(mp, "ui_student");
await mp.goto(`${FE}/bookmarks`, { waitUntil: "networkidle" });
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth);
check(overflow <= 390, `no horizontal overflow @390px (${overflow})`);
await mp.getByRole("button", { name: /Switch to dark mode/i }).click();
check(
  await mp.evaluate(() => document.documentElement.classList.contains("dark")),
  "dark mode applies .dark"
);
await shot(mp, "bm2-mobile-dark");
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
summary("ui-smoke-bookmarks");
