/**
 * UI smoke — /contribute review queue.
 *
 *   Fixture: in_review questions authored by test4 — reviewer is
 *   ui_admin (author ≠ reviewer, so the model guards pass).
 *   Fixtures are deleted in finally so reruns stay deterministic.
 *   1. Reviewer: queue card — context, highlighted key, cap row
 *   2. Approve & publish → backend status flips, queue clears
 *   3. Reject: button stays disabled until a comment, then the
 *      item returns to draft with the comment stored
 *   4. Student branch: /contribute shows the apply nudge
 *
 * Run:  npm run test:ui:contribute
 * Needs: next dev on :3000, backend on :8000, users ui_admin
 * (privileged) + ui_student + test4, and a seeded chapter.
 */
import { chromium } from "playwright";
import { FE, shell, check, shot, summary, login } from "./_harness.mjs";

/** Fixture question → in_review; returns its pk. */
const makeQuestion = (text) =>
  parseInt(
    shell(
      `from questions.models import Question, AnswerOption; ` +
        `from taxonomy.models import Chapter; ` +
        `from core.models import User; ` +
        `a=User.objects.get(username='test4'); ` +
        `q=Question.objects.create(text='${text}',question_type='mcq',` +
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

let qApprove, qReject;
try {
  // ---------- 0. Fixture + login as reviewer ----------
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
  qApprove = makeQuestion("Smoke: which DS gives FIFO order?");
  console.log("  question:", qApprove);
  console.log("== login ==");
  await login(page, "ui_admin");
  check(true, "signed in as reviewer");

  // ---------- 1. Queue card ----------
  console.log("== queue ==");
  await page.goto(`${FE}/contribute`, { waitUntil: "networkidle" });
  await page.getByText(/Review queue · 1 of 1/).waitFor();
  check(true, "queue header: 1 pending");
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
  await page.getByText("Queue clear").waitFor();
  check(true, "approve → item leaves queue");
  const st = shell(
    `from questions.models import Question; ` +
      `q=Question.objects.get(pk=${qApprove}); ` +
      `print(q.status, q.reviews.count())`
  ).trim();
  check(/^published/.test(st), `backend: ${st}`);

  // ---------- 3. Reject (comment required) ----------
  console.log("== reject ==");
  qReject = makeQuestion("Smoke: which DS gives LIFO order?");
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText(/Review queue · 1 of 1/).waitFor();
  await page.getByRole("button", { name: "Reject" }).click();
  check(
    await page.getByRole("button", { name: "Reject" }).isDisabled(),
    "reject disabled until comment"
  );
  await page
    .getByPlaceholder(/author sees this/i)
    .fill("Duplicate of an existing bank item.");
  await page.getByRole("button", { name: "Reject" }).click();
  await page.getByText("Queue clear").waitFor();
  check(true, "reject → item leaves queue");
  const st2 = shell(
    `from questions.models import Question; ` +
      `q=Question.objects.get(pk=${qReject}); ` +
      `r=q.reviews.first(); ` +
      `print(q.status, '|', r.decision, '|', r.comment[:25])`
  ).trim();
  check(/^draft/.test(st2) && /rejected/.test(st2), `backend: ${st2}`);

  // ---------- 4. Student branch ----------
  console.log("== student branch ==");
  const sctx = await browser.newContext();
  const sp = await sctx.newPage();
  sp.setDefaultTimeout(20000);
  await login(sp, "ui_student");
  await sp.goto(`${FE}/contribute`, { waitUntil: "networkidle" });
  await sp.getByText("Contributor access needed").waitFor();
  check(true, "student → access-needed state");
  await sctx.close();
} finally {
  for (const pk of [qApprove, qReject]) {
    if (pk) dropQuestion(pk);
  }
  await browser.close();
}
summary();
