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

await browser.close();
summary();
