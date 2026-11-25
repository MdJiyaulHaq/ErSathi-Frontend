/**
 * UI smoke — exams list + detail + attempt flow.
 *
 *   Fixtures (all SMOKE-prefixed, self-cleaning):
 *   - List seeds: open MOCK, program-less SUBJECT, foreign-program PAST
 *     (hidden from students), future-window MOCK ("Opens"), closed MOCK
 *     ("Closed"), and 12 MOCK pads so the catalog exceeds one page.
 *   - Attempt fixture: fixed-section exam "UI Smoke Exam" holding 3
 *     published questions, open window, prior ui_student attempts
 *     cleared — the script is idempotent.
 *
 *   1. List page: API-truth counts, server-side type filters, window
 *      labels, Load more pagination
 *   2. Detail page: stats, sections, Start exam available, foreign 404
 *   3. Attempt flow: start → paper → two-step submit → time_taken flush
 *
 * Run:  npm run test:ui:exam
 * Needs: next dev on :3000, backend on :8000, users test5 + ui_student,
 * at least 3 published questions.
 */
import { chromium } from "playwright";
import {
  FE,
  shell,
  check,
  shot,
  summary,
  login,
  seedSession,
  apiLogin,
  apiGet,
  attach,
} from "./_harness.mjs";

// ---------- 0a. List seeds ----------
console.log("== list seeds ==");
const listSeed = JSON.parse(
  shell(
    "import json; " +
      "from assessments.models import Exam; " +
      "from taxonomy.models import Program, Field; " +
      "from core.models import User; " +
      "from django.utils import timezone; from datetime import timedelta; " +
      // Self-heal: a crashed run leaves SMOKE exams behind — clear them
      // before seeding (title is unique).
      "Exam.objects.filter(title__startswith='SMOKE').delete(); " +
      "comp = Program.objects.get(code='COMP'); " +
      "med = Field.objects.get(name='Medical'); " +
      "mbbs, _ = Program.objects.get_or_create(code='SMOKE-MBBS', " +
      "defaults={'name': 'SMOKE MBBS', 'field': med}); " +
      "creator = User.objects.filter(is_superuser=True).first(); " +
      "mk = lambda title, **kw: Exam.objects.create(" +
      "title=title, duration=30, created_by=creator, **kw); " +
      "open_ex = mk('SMOKE-MOCK-OPEN', exam_type='MOCK', program=comp, " +
      "opens_at=timezone.now()-timedelta(days=1), " +
      "closes_at=timezone.now()+timedelta(days=1)); " +
      "subj = mk('SMOKE-SUBJECT', exam_type='SUBJECT', program=None); " +
      "past = mk('SMOKE-PAST-FOREIGN', exam_type='PAST', program=mbbs); " +
      "fut = mk('SMOKE-FUTURE', exam_type='MOCK', program=comp, " +
      "opens_at=timezone.now()+timedelta(days=2)); " +
      "closed = mk('SMOKE-CLOSED', exam_type='MOCK', program=comp, " +
      "opens_at=timezone.now()-timedelta(days=3), " +
      "closes_at=timezone.now()-timedelta(days=1)); " +
      "pads = [mk(f'SMOKE-pad-{i}', exam_type='MOCK', program=comp) " +
      "for i in range(12)]; " +
      "print(json.dumps({'open': str(open_ex.id), 'subj': str(subj.id), " +
      "'past': str(past.id), 'fut': str(fut.id), 'closed': str(closed.id), " +
      "'mbbs': mbbs.id}))"
  )
);
console.log("  list seeds:", JSON.stringify(listSeed));

// ---------- 0. Fixture: exam with a fixed section ----------
console.log("== fixture ==");
const examId = shell(
  `from assessments.models import Exam, SectionItem; ` +
    `from questions.models import Question; ` +
    `from core.models import User; ` +
    `from django.utils import timezone; from datetime import timedelta; ` +
    `qs=list(Question.objects.filter(status='published')[:3]); ` +
    `e,_=Exam.objects.get_or_create(title='UI Smoke Exam', defaults={` +
    `'description':'UI smoke fixture — safe to reuse','exam_type':'MOCK',` +
    `'program':None,'duration':30,'pass_score':40,` +
    `'scoring_rule':'all_or_nothing','negative_fraction':0,` +
    `'feedback_mode':'timed','shuffle_options':False,'max_attempts':50,` +
    `'opens_at':timezone.now()-timedelta(days=1),` +
    `'closes_at':timezone.now()+timedelta(days=1),` +
    `'created_by':User.objects.filter(is_superuser=True).first()}); ` +
    `e.opens_at=timezone.now()-timedelta(days=1); ` +
    `e.closes_at=timezone.now()+timedelta(days=1); ` +
    `e.save(update_fields=['opens_at','closes_at']); ` +
    `e.attempts.filter(user__username='ui_student').delete(); ` +
    `s,_=e.sections.get_or_create(position=0, defaults={` +
    `'title':'Part A','kind':'fixed','shuffle_questions':False}); ` +
    `s.items.all().delete(); ` +
    `[SectionItem.objects.create(section=s,question=q,position=i) ` +
    `for i,q in enumerate(qs)]; ` +
    `print(e.id)`
).trim();
console.log("  exam:", examId);

const cleanup = () =>
  shell(
    "from assessments.models import Exam; " +
      "from taxonomy.models import Program; " +
      // Title-prefix delete covers THIS run's seeds AND leftovers
      // from any crashed run (self-healing).
      "Exam.objects.filter(title__startswith='SMOKE').delete(); " +
      "Program.objects.filter(code='SMOKE-MBBS').delete()"
  );

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(20000);
const errors = [];
const bad = [];
attach(page, errors, bad);
const injectedFailures = new Set();
let injected503Count = 0;
const failWith503 = async (route) => {
  injectedFailures.add(route.request().url());
  injected503Count += 1;
  await route.fulfill({
    status: 503,
    contentType: "application/json",
    body: "{}",
  });
};

const rows = () => page.locator("ul.divide-y li");
const refetch = () =>
  page.waitForResponse(
    (r) =>
      r.url().includes("/api/v1/assessments/exams/") &&
      r.status() === 200 &&
      !r.url().includes("/attempts/")
  );

// ---------- 1. List page (student view) ----------
console.log("== list page ==");
const t5 = await apiLogin("test5");
await login(page, "test5");
let allowExamListRetry = false;
const failExamListUntilRetry = async (route) => {
  const url = new URL(route.request().url());
  if (
    !allowExamListRetry &&
    route.request().method() === "GET" &&
    url.pathname.endsWith("/assessments/exams/")
  ) {
    await failWith503(route);
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/assessments/exams/**", failExamListUntilRetry);
await page.goto(`${FE}/exams`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Exams", level: 1 }).waitFor();
await page
  .getByRole("alert")
  .getByText(/Couldn't load exams/)
  .waitFor();
check(true, "exam list failure is visible and retryable");
const examListRetryResponse = page.waitForResponse(
  (response) =>
    new URL(response.url()).pathname.endsWith("/assessments/exams/") &&
    response.status() === 200
);
allowExamListRetry = true;
await page.getByRole("button", { name: "Try again" }).click();
await examListRetryResponse;
await page.unroute(
  "**/api/v1/assessments/exams/**",
  failExamListUntilRetry
);
check(true, "exams page renders");

const allTruth = await apiGet(t5, "/assessments/exams/?page_size=100");
check(
  allTruth.results.every((e) => !e.title.startsWith("SMOKE-PAST-FOREIGN")),
  "foreign-program exam absent from student API"
);
check(
  (await rows().count()) === Math.min(allTruth.results.length, 12),
  `page 1 renders up to 12 rows (API truth: ${allTruth.results.length})`
);

await page.setViewportSize({ width: 390, height: 844 });
const mobileWidth = await page.evaluate(
  () => document.documentElement.scrollWidth <= window.innerWidth
);
check(mobileWidth, "exam list has no horizontal overflow at 390px");
await Promise.all([
  refetch(),
  page.getByRole("button", { name: "Entrance", exact: true }).click(),
]);
check(
  await page
    .getByRole("button", { name: "Entrance", exact: true })
    .getAttribute("aria-pressed")
    .then((pressed) => pressed === "true"),
  "last exam filter remains usable on mobile"
);
await Promise.all([
  refetch(),
  page.getByRole("button", { name: "All", exact: true }).click(),
]);
await page.setViewportSize({ width: 1280, height: 900 });

// Server-side type filters — counts come from the API, not the DOM.
for (const [label, type] of [
  ["Mock", "MOCK"],
  ["Subject", "SUBJECT"],
  ["Past Paper", "PAST"],
]) {
  const truth = await apiGet(
    t5,
    `/assessments/exams/?exam_type=${type}&page_size=100`
  );
  await Promise.all([
    refetch(),
    page.getByRole("button", { name: label, exact: true }).click(),
  ]);
  const expected = Math.min(truth.results.length, 12);
  check(
    (await rows().count()) === expected,
    `${label} filter → ${expected} rows (API: ${truth.results.length})`
  );
}
// Empty state — find a type with zero visible exams for test5
// (dev data varies; PAST may legitimately have entries).
const TYPE_LABEL = {
  MOCK: "Mock",
  SUBJECT: "Subject",
  CHAPTER: "Chapter",
  PAST: "Past Paper",
  ENTRANCE: "Entrance",
};
let emptyType = null;
for (const t of Object.keys(TYPE_LABEL)) {
  const tr = await apiGet(t5, `/assessments/exams/?exam_type=${t}&page_size=1`);
  if (tr.results.length === 0) {
    emptyType = t;
    break;
  }
}
if (emptyType) {
  await Promise.all([
    refetch(),
    page
      .getByRole("button", { name: TYPE_LABEL[emptyType], exact: true })
      .click(),
  ]);
  await page.getByText("No exams available").waitFor();
  check(true, `empty filter (${TYPE_LABEL[emptyType]}) shows empty state`);
} else {
  check(true, "every type has exams — empty state untested here");
}
await Promise.all([
  refetch(),
  page.getByRole("button", { name: "All", exact: true }).click(),
]);

// A late response for an earlier filter must not replace the active filter.
const delayedMockFilter = async (route) => {
  const url = new URL(route.request().url());
  if (url.searchParams.get("exam_type") === "MOCK") {
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  await route.continue();
};
await page.route("**/api/v1/assessments/exams/**", delayedMockFilter);
const oldMockRequest = page.waitForRequest((request) => {
  const url = new URL(request.url());
  return (
    url.pathname.endsWith("/assessments/exams/") &&
    url.searchParams.get("exam_type") === "MOCK"
  );
});
await page.getByRole("button", { name: "Mock", exact: true }).click();
await oldMockRequest;
const entranceTruth = await apiGet(
  t5,
  "/assessments/exams/?exam_type=ENTRANCE&page_size=100"
);
const entranceResponse = page.waitForResponse((response) => {
  const url = new URL(response.url());
  return (
    url.pathname.endsWith("/assessments/exams/") &&
    url.searchParams.get("exam_type") === "ENTRANCE" &&
    response.status() === 200
  );
});
await page.getByRole("button", { name: "Entrance", exact: true }).click();
await entranceResponse;
await page.waitForTimeout(1300);
check(
  (await rows().count()) === Math.min(entranceTruth.results.length, 12),
  "late Mock response cannot replace Entrance results"
);
await page.unroute("**/api/v1/assessments/exams/**", delayedMockFilter);
await Promise.all([
  refetch(),
  page.getByRole("button", { name: "All", exact: true }).click(),
]);

// Load more appends the next page.
if (allTruth.results.length > 12) {
  let allowLoadMoreRetry = false;
  const failSecondPageUntilRetry = async (route) => {
    const url = new URL(route.request().url());
    if (
      !allowLoadMoreRetry &&
      route.request().method() === "GET" &&
      url.pathname.endsWith("/assessments/exams/") &&
      url.searchParams.get("page") === "2"
    ) {
      await failWith503(route);
      return;
    }
    await route.continue();
  };
  await page.route(
    "**/api/v1/assessments/exams/**",
    failSecondPageUntilRetry
  );
  await page.getByRole("button", { name: "Load more" }).click();
  await page.getByRole("alert").getByText(/Couldn't load more exams/).waitFor();
  check(true, "load-more failure is visible");
  const loadMoreRetryResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname.endsWith("/assessments/exams/") &&
      url.searchParams.get("page") === "2" &&
      response.status() === 200
    );
  });
  allowLoadMoreRetry = true;
  await page.getByRole("button", { name: "Try again" }).click();
  await loadMoreRetryResponse;
  await page.unroute(
    "**/api/v1/assessments/exams/**",
    failSecondPageUntilRetry
  );
  await Promise.all([
    page.waitForFunction(
      (n) => document.querySelectorAll("ul.divide-y li").length >= n,
      Math.min(allTruth.results.length, 24)
    ),
  ]);
  const expected = Math.min(allTruth.results.length, 24);
  await page.waitForFunction(
    (n) => document.querySelectorAll("ul.divide-y li").length >= n,
    expected
  );
  check(
    (await rows().count()) === expected,
    `Load more appends (${expected} total)`
  );
  check(
    (await page.getByRole("button", { name: "Load more" }).count()) ===
      (allTruth.results.length > 24 ? 1 : 0),
    "Load more visibility matches remaining pages"
  );
} else {
  check(true, `catalog fits one page (${allTruth.results.length}) — skip`);
}

// Window labels — the typed seeds sit behind the 12 newest pads, so
// they only render once page 2 is loaded (or on page 1 if the catalog
// is small enough that everything fits).
const card = (title) => rows().filter({ hasText: title });
check(
  (await card("SMOKE-MOCK-OPEN").getByText("Open", { exact: true }).count()) ===
    1,
  "open exam shows Open label"
);
check(
  (await card("SMOKE-FUTURE").getByText(/Opens/).count()) === 1,
  "future exam shows Opens label"
);
check(
  (await card("SMOKE-CLOSED").getByText("Closed", { exact: true }).count()) ===
    1,
  "closed exam shows Closed label"
);

// ---------- 2. Detail page (student view) ----------
console.log("== detail page ==");
let allowDetailRetry = false;
const failExamDetailUntilRetry = async (route) => {
  const url = new URL(route.request().url());
  if (
    !allowDetailRetry &&
    route.request().method() === "GET" &&
    url.pathname === `/api/v1/assessments/exams/${listSeed.open}/`
  ) {
    await failWith503(route);
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/assessments/exams/**", failExamDetailUntilRetry);
await page.goto(`${FE}/exams/${listSeed.open}`, { waitUntil: "networkidle" });
await page
  .getByRole("alert")
  .getByText(/Couldn't load this exam/)
  .waitFor();
check(true, "exam detail load failure is visible and retryable");
const detailRetryResponse = page.waitForResponse(
  (response) =>
    new URL(response.url()).pathname ===
      `/api/v1/assessments/exams/${listSeed.open}/` &&
    response.status() === 200
);
allowDetailRetry = true;
await page.getByRole("button", { name: "Try again" }).click();
await detailRetryResponse;
await page.unroute(
  "**/api/v1/assessments/exams/**",
  failExamDetailUntilRetry
);
await page.getByRole("button", { name: "Start exam" }).waitFor();
check(true, "detail renders with Start exam");
await page.setViewportSize({ width: 390, height: 844 });
check(
  await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth
  ),
  "exam detail has no horizontal overflow at 390px"
);
await page.setViewportSize({ width: 1280, height: 900 });
await shot(page, "x1-detail.png");

let allowAttemptsRetry = false;
const failAttemptsUntilRetry = async (route) => {
  const url = new URL(route.request().url());
  if (
    !allowAttemptsRetry &&
    route.request().method() === "GET" &&
    url.pathname === `/api/v1/assessments/exams/${listSeed.open}/attempts/`
  ) {
    await failWith503(route);
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/assessments/exams/**", failAttemptsUntilRetry);
await page.goto(`${FE}/exams/${listSeed.open}`, { waitUntil: "networkidle" });
await page
  .getByRole("alert")
  .getByText(/Couldn't load your attempts/)
  .waitFor();
check(
  await page.getByRole("button", { name: "Start exam" }).isDisabled(),
  "starting is blocked until attempt history loads"
);
const attemptsRetryResponse = page.waitForResponse(
  (response) =>
    new URL(response.url()).pathname ===
      `/api/v1/assessments/exams/${listSeed.open}/attempts/` &&
    response.status() === 200
);
allowAttemptsRetry = true;
await page.getByRole("button", { name: "Try again" }).click();
await attemptsRetryResponse;
await page.unroute(
  "**/api/v1/assessments/exams/**",
  failAttemptsUntilRetry
);
await page.getByRole("button", { name: "Start exam" }).waitFor();
check(true, "attempt history retry restores the detail state");

// Foreign-program exam → 404 for students.
await page.goto(`${FE}/exams/${listSeed.past}`, { waitUntil: "networkidle" });
await page.getByText("Exam not found").waitFor();
check(true, "foreign-program exam → not found for student");

// ---------- 3. Attempt flow ----------
console.log("== attempt flow ==");
// Already authed as test5 — seedSession swaps the JWT for ui_student
// on the next navigation (the login form would redirect away).
await seedSession(page, "ui_student");
await page.goto(`${FE}/exams`, { waitUntil: "networkidle" });
check(true, "signed in as ui_student");

// ---------- 2. Detail → start ----------
console.log("== start ==");
await page.goto(`${FE}/exams/${examId}`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Start exam" }).waitFor();
check(true, "exam detail renders, Start exam available");
await shot(page, "e1-detail.png");
await page.getByRole("button", { name: "Start exam" }).click();
await page.waitForURL(/\/exams\/.+\/attempts\/.+/);
check(true, "start → attempt page");
const opt = page.locator("ul.space-y-2 li button").first();
await opt.waitFor();
const attemptId = new URL(page.url()).pathname.split("/").at(-1);
const attemptApiPath =
  `/api/v1/assessments/exams/${examId}/attempts/${attemptId}/`;
let allowAttemptLoadRetry = false;
const failAttemptLoadUntilRetry = async (route) => {
  const url = new URL(route.request().url());
  if (
    !allowAttemptLoadRetry &&
    route.request().method() === "GET" &&
    url.pathname === attemptApiPath
  ) {
    await failWith503(route);
    return;
  }
  await route.continue();
};
await page.route(
  "**/api/v1/assessments/exams/**",
  failAttemptLoadUntilRetry
);
await page.reload({ waitUntil: "networkidle" });
await page
  .getByRole("alert")
  .getByText(/Couldn't load this attempt/)
  .waitFor();
check(true, "attempt load failure is visible and retryable");
const attemptRetryResponse = page.waitForResponse(
  (response) =>
    new URL(response.url()).pathname === attemptApiPath &&
    response.status() === 200
);
allowAttemptLoadRetry = true;
await page.getByRole("button", { name: "Try again" }).click();
await attemptRetryResponse;
await page.unroute(
  "**/api/v1/assessments/exams/**",
  failAttemptLoadUntilRetry
);
await opt.waitFor();
await page.setViewportSize({ width: 390, height: 844 });
check(
  await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth
  ),
  "exam attempt has no horizontal overflow at 390px"
);
await page.setViewportSize({ width: 1280, height: 900 });
check(true, "paper renders with options");
await shot(page, "e2-attempt.png");

// ---------- 3. Answer one item, then two-step submit ----------
console.log("== submit ==");
// Answering exercises the submit-time flush: the frontend re-sends
// the open slot's accumulated dwell as time_taken before posting.
await opt.click();
let allowSubmitRetry = false;
const failSubmitUntilRetry = async (route) => {
  if (!allowSubmitRetry && route.request().method() === "POST") {
    await failWith503(route);
    return;
  }
  await route.continue();
};
await page.route(
  /\/api\/v1\/assessments\/exams\/[^/]+\/attempts\/[^/]+\/submit\/$/,
  failSubmitUntilRetry
);
await page.getByRole("button", { name: "Submit" }).click();
await page
  .getByRole("button", { name: /Submit with \d+ unanswered/ })
  .click();
await page
  .getByRole("alert")
  .getByText(/Couldn't submit the exam/)
  .waitFor();
check(true, "failed exam submission is visible and retryable");
allowSubmitRetry = true;
await page.getByRole("button", { name: "Submit" }).click();
await page
  .getByRole("button", { name: /Submit with \d+ unanswered/ })
  .click();
await page.unroute(
  /\/api\/v1\/assessments\/exams\/[^/]+\/attempts\/[^/]+\/submit\/$/,
  failSubmitUntilRetry
);
await page.waitForTimeout(2000);
check(
  !(await page
    .getByRole("button", { name: "Submit" })
    .isVisible()
    .catch(() => false)),
  "submit accepted — Submit button gone"
);
await page.setViewportSize({ width: 390, height: 844 });
check(
  await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth
  ),
  "exam results have no horizontal overflow at 390px"
);
await page.setViewportSize({ width: 1280, height: 900 });
await shot(page, "e3-submitted.png");
const st = shell(
  `from assessments.models import ExamAttempt; ` +
    `a=ExamAttempt.objects.filter(` +
    `user__username='ui_student',exam__title='UI Smoke Exam'` +
    `).latest('attempt_no'); ` +
    `flushed=a.paper.filter(time_taken__gt=0).count(); ` +
    `print(a.status, '|', flushed, '/', a.paper.count())`
).trim();
check(/^completed/.test(st), `attempt completed — ${st}`);
// The submit-time flush writes the open slot's dwell — at least
// one item must carry time_taken even with zero answers.
check(/\|\s*[1-9]\d*\s*\//.test(st), `time_taken flushed — ${st}`);

// ---------- hygiene ----------
// The foreign-exam detail check deliberately triggers a 404 (exam +
// its attempts sub-resource) — that's the behavior under test, not a
// failure. Exclude those URLs; every OTHER 404 still counts.
const foreignPrefix = `/assessments/exams/${listSeed.past}/`;
const realBad = bad.filter(
  (b) =>
    !b.includes(foreignPrefix) &&
    ![...injectedFailures].some((url) => b.includes(url))
);
let remainingInjected503s = injected503Count;
const realErrors = errors.filter((e) => {
  if (
    remainingInjected503s > 0 &&
    e.includes("server responded with a status of 503")
  ) {
    remainingInjected503s -= 1;
    return false;
  }
  return !e.includes("404");
});
check(
  realErrors.length === 0,
  `no console/page errors${realErrors.length ? ": " + realErrors[0] : ""}`
);
check(
  realBad.length === 0,
  `no failed requests${realBad.length ? ": " + realBad[0] : ""}`
);

await browser.close();
cleanup();
console.log("  seeds cleaned up");
summary();
