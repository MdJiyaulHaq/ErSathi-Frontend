/**
 * UI smoke — exam attempt flow.
 *
 *   Fixture: a fixed-section exam "UI Smoke Exam" holding 3
 *   published questions, open window, prior ui_student attempts
 *   cleared — the script is idempotent.
 *   1. Detail page renders with "Start exam"
 *   2. Start → attempt page: paper + countdown
 *   3. Two-step submit ("Submit" → "Submit with N unanswered?")
 *      → backend shows the attempt completed and the open slot's
 *      dwell flushed into time_taken (the submit-time timing fix)
 *
 * Run:  npm run test:ui:exam
 * Needs: next dev on :3000, backend on :8000, user ui_student,
 * at least 3 published questions.
 */
import { chromium } from "playwright";
import { FE, shell, check, shot, summary, login } from "./_harness.mjs";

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

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(20000);

// ---------- 1. Login ----------
console.log("== login ==");
await login(page, "ui_student");
check(true, "signed in");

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
check(true, "paper renders with options");
await shot(page, "e2-attempt.png");

// ---------- 3. Answer one item, then two-step submit ----------
console.log("== submit ==");
// Answering exercises the submit-time flush: the frontend re-sends
// the open slot's accumulated dwell as time_taken before posting.
await opt.click();
await page.getByRole("button", { name: "Submit" }).click();
await page
  .getByRole("button", { name: /Submit with \d+ unanswered/ })
  .click();
await page.waitForTimeout(2000);
check(
  !(await page
    .getByRole("button", { name: "Submit" })
    .isVisible()
    .catch(() => false)),
  "submit accepted — Submit button gone"
);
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

await browser.close();
summary();
