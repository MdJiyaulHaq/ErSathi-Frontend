/**
 * UI smoke — practice flow.
 *
 *   1. Preset card renders; starting it opens the question runner
 *      (options + Exit)
 *   2. Answer + Submit → feedback reveal; the QuestionAttempt row
 *      lands in the DB with time_taken populated (timing fix)
 *   3. Exit → back to the preset view
 *
 * Run:  npm run test:ui:practice
 * Needs: next dev on :3000, backend on :8000, user ui_student with
 * a complete profile, published questions for their program.
 */
import { chromium } from "playwright";
import { FE, shell, check, shot, summary, login } from "./_harness.mjs";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(20000);

// ---------- 1. Login ----------
console.log("== login ==");
await login(page, "ui_student");
check(true, "signed in");

// ---------- 2. Preset → runner ----------
console.log("== preset ==");
await page.goto(`${FE}/practice`, { waitUntil: "networkidle" });
const preset = page.locator("button", { hasText: "Quick practice" });
await preset.waitFor();
check(true, "'Quick practice' preset renders");
await preset.click();
const options = page.locator("div.mt-5.flex.flex-col button");
await options.first().waitFor();
check(true, "runner renders question options");
check(
  await page.getByRole("button", { name: "Exit" }).isVisible(),
  "Exit button present"
);
await shot(page, "p1-runner.png");

// ---------- 3. Answer + submit → attempt row ----------
console.log("== answer ==");
const before = parseInt(
  shell(
    `from progress.models import QuestionAttempt; ` +
      `print(QuestionAttempt.objects.filter(user__username='ui_student').count())`
  ).trim(),
  10
);
await options.first().click();
await page.getByRole("button", { name: "Submit" }).click();
await page.getByText(/^(Correct|Incorrect)$/).waitFor();
check(true, "submit → feedback reveal");
const out = shell(
  `from progress.models import QuestionAttempt; ` +
    `qs=QuestionAttempt.objects.filter(user__username='ui_student'); ` +
    `a=qs.latest('created_at'); ` +
    `print(qs.count(), '|', a.time_taken)`
).trim();
const [cnt, t] = out.split("|").map((s) => s.trim());
check(
  parseInt(cnt, 10) === before + 1,
  `attempt row created (${before} → ${cnt})`
);
check(t !== "None", `time_taken recorded (${t}s)`);
await shot(page, "p2-submitted.png");

// ---------- 4. Exit → presets ----------
console.log("== exit ==");
await page.getByRole("button", { name: "Exit" }).click();
await page.locator("button", { hasText: "Quick practice" }).waitFor();
check(true, "Exit returns to the preset view");

// ---------- 5. Deep links ----------
console.log("== deep links ==");
const qids = shell(
  `from questions.models import Question; ` +
    `qs=Question.objects.filter(status='published')[:2]; ` +
    `print('|'.join(str(q.pk) for q in qs) + '|' + qs[0].text[:40])`
)
  .trim()
  .split("|");
const [q1, q2, q1Text] = qids;
await page.goto(`${FE}/practice?question=${q1}`, {
  waitUntil: "networkidle",
});
await page.locator("div.mt-5.flex.flex-col button").first().waitFor();
check(
  await page.getByText(q1Text, { exact: false }).first().isVisible(),
  "?question=N loads that question"
);
await page.getByRole("button", { name: "Exit" }).click();
await page.locator("button", { hasText: "Quick practice" }).waitFor();

await page.goto(`${FE}/practice?question=${q2}`, {
  waitUntil: "networkidle",
});
await page.locator("div.mt-5.flex.flex-col button").first().waitFor();
check(true, "second deep link also loads (guard reset)");
await page.getByRole("button", { name: "Exit" }).click();
await page.locator("button", { hasText: "Quick practice" }).waitFor();

// ---------- 6. Stale-UI regression ----------
// A deep-link click must swap to the loading skeleton immediately —
// the old view must not stay mounted/interactive while the question
// fetch is in flight. goto() can't reproduce this (a fresh page has
// no prior UI): the real path is a client-side Link navigation, so
// click an actual bookmark row with the fetch artificially delayed.
console.log("== stale-UI on slow deep link ==");
shell(
  `from core.models import User; from engagement.models import BookmarkedItem; ` +
    `u=User.objects.get(username='ui_student'); ` +
    `BookmarkedItem.objects.get_or_create(user=u, question_id=${q1})`
);
await page.goto(`${FE}/bookmarks`, { waitUntil: "networkidle" });
const QUESTION_DETAIL = /\/api\/v1\/questions\/\d+\//;
await page.route(QUESTION_DETAIL, async (route) => {
  await new Promise((r) => setTimeout(r, 900));
  await route.continue();
});
const row = page.locator(`a[href="/practice?question=${q1}"]`);
await row.click();
await page.locator('[class*="animate-pulse"]').first().waitFor();
check(true, "skeleton shows immediately on deep-link click");
// App Router keeps the previous segment mounted-but-hidden for
// instant back-nav — the guarantee is that it can't be seen or
// interacted with during the fetch, not that it leaves the DOM.
await row.waitFor({ state: "hidden" });
check(true, "stale view hidden during fetch");
await options.first().waitFor(); // question card lands after the delay
await page.unroute(QUESTION_DETAIL); // handler must finish before unroute
check(true, "question resolves after the delay");
await page.getByRole("button", { name: "Exit" }).click();
await page.locator("button", { hasText: "Quick practice" }).waitFor();
shell(
  `from engagement.models import BookmarkedItem; ` +
    `BookmarkedItem.objects.filter(user__username='ui_student', question_id=${q1}).delete()`
);

await browser.close();
summary();
