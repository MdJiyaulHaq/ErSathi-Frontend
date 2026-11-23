/**
 * UI smoke — /contribute review queue.
 *
 *   Fixtures (self-cleaning): two in_review questions authored by
 *   test4 — reviewer is ui_admin (author ≠ reviewer, so the model
 *   guards pass). test4's own in_review leftovers are cleared first
 *   so reruns stay deterministic; other authors' items are handled
 *   by navigating to the fixture question's API-found index.
 *
 *   1. Reviewer: queue header matches API count, card context,
 *      highlighted key, author, chapter
 *   2. Approve & publish → backend status flips, queue count drops
 *   3. Reject: button stays disabled until a comment, then the item
 *      returns to draft with the comment stored
 *   4. Contributor branch: test4 sees "Open the workspace"
 *   5. Student branch: ui_student (roles cleared) sees the apply nudge
 *
 * Run:  npm run test:ui:contribute
 * Needs: next dev on :3000, backend on :8000, users ui_admin
 * (privileged) + ui_student + test4, and a seeded chapter.
 */
import { chromium } from "playwright";
import {
  FE,
  shell,
  check,
  shot,
  summary,
  login,
  apiLogin,
  apiGet,
  attach,
} from "./_harness.mjs";

/** Fixture question → in_review; returns its pk. */
const makeQuestion = (text) =>
  parseInt(
    shell(
      `from questions.models import Question, AnswerOption; ` +
        `from taxonomy.models import Chapter; ` +
        `from core.models import User; ` +
        `a=User.objects.get(username='test4'); ` +
        `q=Question.objects.create(text='${text}',` +
        `question_type='single_best_answer',` +
        `chapter=Chapter.objects.order_by('pk').first(),marks=1,difficulty='easy',` +
        `explanation='Queues insert at the rear.',created_by=a); ` +
        `[AnswerOption.objects.create(question=q,text=t,is_correct=c,` +
        `position=i+1) for i,(t,c) in enumerate(` +
        `[('Stack',False),('Queue',True),('Heap',False),('Tree',False)])]; ` +
        `q.submit_for_review(); print(q.pk)`
    ).trim(),
    10
  );

const dropQuestion = (pk) =>
  shell(`from questions.models import Question; ` +
    `Question.objects.filter(pk=${pk}).delete()`);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(20000);
const errors = [];
const bad = [];
attach(page, errors, bad);

let qApprove, qReject;
try {
  // ---------- 0. Fixture + roles ----------
  console.log("== fixture ==");
  // Student-branch check needs ui_student plain — prior smoke
  // runs walk them to Content Manager. Clear roles + applications;
  // the profile stays (it passes the onboarding gate).
  shell(
    `from core.models import User; ` +
      `u=User.objects.get(username='ui_student'); ` +
      `u.role_applications.all().delete(); ` +
      `u.groups.clear(); u.is_staff=False; u.save()`
  );
  // Reviewer needs Content Managers membership + a StudentProfile —
  // other suites clear groups in cleanup, and AuthGate redirects
  // profile-less users to /onboarding. Set both rather than rely on
  // leftovers.
  shell(
    `from core.models import User, StudentProfile; ` +
      `from django.contrib.auth.models import Group; ` +
      `from taxonomy.models import Program; ` +
      `u=User.objects.get(username='ui_admin'); u.is_staff=True; u.save(); ` +
      `Group.objects.get_or_create(name='Content Managers')[0].user_set.add(u); ` +
      `StudentProfile.objects.get_or_create(user=u, defaults={` +
      `'first_name':'UI','last_name':'Admin','university':'IOE Pulchowk',` +
      `'program':Program.objects.order_by('pk').first()})`
  );
  // Contributor branch needs a login-able contributor — test4's
  // password isn't the harness default, so seed a dedicated one.
  shell(
    `from core.models import User, StudentProfile; ` +
      `from django.contrib.auth.models import Group; ` +
      `from taxonomy.models import Program; ` +
      `u,_=User.objects.get_or_create(username='ui_contrib_smoke', ` +
      `defaults={'email':'ui_contrib_smoke@example.com'}); ` +
      `u.set_password('Test1234!'); u.is_staff=True; u.save(); ` +
      `Group.objects.get_or_create(name='Contributor')[0].user_set.add(u); ` +
      `StudentProfile.objects.get_or_create(user=u, defaults={` +
      `'first_name':'UI','last_name':'Contrib','university':'IOE Pulchowk',` +
      `'program':Program.objects.order_by('pk').first()})`
  );
  // Self-heal: clear test4's own in_review leftovers from crashed
  // runs so the queue indices are predictable.
  shell(
    `from questions.models import Question; ` +
      `from core.models import User; ` +
      `a=User.objects.get(username='test4'); ` +
      `Question.objects.filter(created_by=a, status='in_review').delete()`
  );
  qApprove = makeQuestion("Smoke: which DS gives FIFO order?");
  qReject = makeQuestion("Smoke: which DS gives LIFO order?");
  console.log("  questions:", qApprove, qReject);

  const admin = await apiLogin("ui_admin");
  /** Current in-review queue as the API sees it. */
  const queueTruth = () =>
    apiGet(admin, "/questions/?status=in_review&ordering=created_at&page_size=100");
  /** Index of a fixture question in the current queue (-1 if gone). */
  const indexOf = async (qid) =>
    (await queueTruth()).results.findIndex((r) => r.id === qid);
  /** Click the nav pill for a queue index and wait for the card. */
  const goTo = async (idx) => {
    await page.getByRole("button", { name: `Question ${idx + 1}` }).click();
    await page.waitForTimeout(150);
  };
  /** Wait until the queue reflects `n` remaining items — the header
   *  shows "of n" while items exist; an empty queue swaps to the
   *  "Queue clear" empty state (no header). */
  const waitQueueCount = async (n) => {
    if (n === 0) {
      await page.getByText("Queue clear").waitFor();
    } else {
      await page.waitForFunction(
        (k) => document.body.innerText.includes(`of ${k}`),
        n
      );
    }
  };

  console.log("== login ==");
  await login(page, "ui_admin");
  check(true, "signed in as reviewer");

  // ---------- 1. Queue card ----------
  console.log("== queue ==");
  await page.goto(`${FE}/contribute`, { waitUntil: "networkidle" });
  const truth0 = await queueTruth();
  const total0 = truth0.count;
  check(total0 >= 2, `API queue has ${total0} in_review (≥2 fixtures)`);
  // Header shows the CURRENT index — after navigation it changes, so
  // assert the total against the API count once we're positioned.
  const idxApprove = await indexOf(qApprove);
  check(idxApprove >= 0, "approve fixture is in the queue");
  await goTo(idxApprove);
  await page
    .getByText(new RegExp(`Review queue · ${idxApprove + 1} of ${total0}`))
    .waitFor();
  check(true, `queue header: ${idxApprove + 1} of ${total0} (API truth)`);
  const t = await page.locator("main").innerText();
  check(/FIFO/.test(t), "question text rendered");
  check(/by test4/.test(t), "author shown");
  check(/Ch\. /.test(t), "chapter context shown");
  check(
    (await page.locator("div.mt-5 > div.border-mint").count()) === 1,
    "correct option highlighted"
  );
  await shot(page, "c1-queue.png");

  // ---------- 2. Approve ----------
  console.log("== approve ==");
  await page.getByRole("button", { name: /Approve & publish/ }).click();
  // Queue count drops by one; the fixture leaves the queue.
  await waitQueueCount(total0 - 1);
  check(true, "approve → queue count decremented");
  const st = shell(
    `from questions.models import Question; ` +
      `q=Question.objects.get(pk=${qApprove}); ` +
      `print(q.status, q.reviews.count())`
  ).trim();
  check(/^published/.test(st), `backend: ${st}`);

  // ---------- 3. Reject (comment required) ----------
  console.log("== reject ==");
  // Indices shifted after the removal — re-find the reject fixture.
  const idxReject = await indexOf(qReject);
  check(idxReject >= 0, "reject fixture still in queue");
  await goTo(idxReject);
  await page.getByRole("button", { name: "Reject" }).click();
  check(
    await page.getByRole("button", { name: "Reject" }).isDisabled(),
    "reject disabled until comment"
  );
  await page
    .getByPlaceholder(/author sees this/i)
    .fill("Duplicate of an existing bank item.");
  await page.getByRole("button", { name: "Reject" }).click();
  await waitQueueCount(total0 - 2);
  check(true, "reject → queue count decremented");
  const st2 = shell(
    `from questions.models import Question; ` +
      `q=Question.objects.get(pk=${qReject}); ` +
      `r=q.reviews.first(); ` +
      `print(q.status, '|', r.decision, '|', r.comment[:25])`
  ).trim();
  check(/^draft/.test(st2) && /rejected/.test(st2), `backend: ${st2}`);

  // ---------- 4. Contributor branch ----------
  console.log("== contributor branch ==");
  const cctx = await browser.newContext();
  const cp = await cctx.newPage();
  cp.setDefaultTimeout(20000);
  attach(cp, errors, bad);
  await login(cp, "ui_contrib_smoke");
  await cp.goto(`${FE}/contribute`, { waitUntil: "networkidle" });
  await cp.getByText("Open the workspace").waitFor();
  check(true, "contributor → workspace link");
  await cctx.close();

  // ---------- 5. Student branch ----------
  console.log("== student branch ==");
  const sctx = await browser.newContext();
  const sp = await sctx.newPage();
  sp.setDefaultTimeout(20000);
  attach(sp, errors, bad);
  await login(sp, "ui_student");
  await sp.goto(`${FE}/contribute`, { waitUntil: "networkidle" });
  await sp.getByText("Contributor access needed").waitFor();
  check(true, "student → access-needed state");
  await sctx.close();

  // ---------- hygiene ----------
  check(
    errors.length === 0,
    `no console/page errors${errors.length ? ": " + errors[0] : ""}`
  );
  check(
    bad.length === 0,
    `no failed requests${bad.length ? ": " + bad[0] : ""}`
  );
} finally {
  for (const pk of [qApprove, qReject]) {
    if (pk) dropQuestion(pk);
  }
  await browser.close();
}
summary();
