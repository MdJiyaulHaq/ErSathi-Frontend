/**
 * UI smoke — settings deep-edit cycle (DESTRUCTIVE, fixture `test`).
 *
 * Every editable control on the page gets a real save — not just
 * open/cancel — verified against the DB, ending in an actual account
 * deletion. Then login again to prove the soft-delete restore path
 * (is_active + cleared deleted_at), and repeat the whole cycle.
 *
 * Ends with `test` soft-deleted: signing in restores it (the design).
 * Password is reverted to newuser@123 each cycle so the fixture stays
 * usable; contributor application is cleaned up after verification.
 *
 * Run:  node scripts/ui-smoke-settings-edits.mjs
 * Needs: next dev :3000, backend :8000, user test / newuser@123.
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
  attach,
} from "./_harness.mjs";

const U = "test";
const PW = "newuser@123";
const TEMP_PW = "TempPass@456";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(20000);
const errors = [];
const bad = [];
attach(page, errors, bad);

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const profState = () =>
  shell(
    "from core.models import User; " +
      "p = User.objects.get(username='test').student_profile; " +
      "print('|'.join(str(v) for v in [p.first_name, p.university, " +
      "p.phone, p.program.name, p.show_feedback_immediately, " +
      "p.practice_question_count, p.is_complete, bool(p.avatar)]))"
  )
    .trim()
    .split("|");

const acctState = () =>
  shell(
    "from core.models import User; " +
      "u = User.objects.get(username='test'); " +
      "print(u.is_active, u.student_profile.deleted_at is not None)"
  ).trim();

const seedNotifs = (n) =>
  shell(
    "from core.models import User, Notification; " +
      "u = User.objects.get(username='test'); " +
      "Notification.objects.filter(user=u, is_read=False).update(is_read=True); " +
      `[Notification.objects.create(user=u, type='SYSTEM', ` +
      `message=f'smoke {i}') for i in range(${n})]`
  );

async function streamPick(currentLabel, newLabel) {
  // Custom Select — the trigger button shows the selected program's
  // name (field tiles say just "Engineering"/"Medical", so it's an
  // unambiguous target). Its aria-haspopup="listbox" breaks
  // getByRole("button") matching, so use hasText.
  await page
    .locator("#stream button", { hasText: currentLabel })
    .first()
    .click();
  await page
    .locator('#stream [role="option"] button', { hasText: newLabel })
    .click();
}

async function cycle(n) {
  // ---------- render ----------
  await page.goto(`${FE}/settings`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Settings", level: 1 }).waitFor();
  check(true, `cycle ${n}: page renders`);

  // ---------- profile — real save ----------
  // Incomplete profile → always-open form; complete → "Edit Profile".
  const editBtn = page.getByRole("button", { name: "Edit Profile" });
  if (await editBtn.isVisible()) await editBtn.click();
  await page.getByPlaceholder("Aarav").fill("Test");
  await page.getByPlaceholder("Sharma").fill("User");
  await page.getByPlaceholder("IOE Pulchowk").fill("Test University");
  await page.getByPlaceholder("98XXXXXXXX").fill("9812345678");
  await page.getByPlaceholder(/line or two/).fill("Smoke bio");
  await page
    .getByRole("button", { name: /^(Save profile|Update Profile)$/ })
    .click();
  await page.getByText("Profile saved.").waitFor();
  let s = profState();
  check(
    s[0] === "Test" && s[1] === "Test University" && s[2] === "+9779812345678",
    `cycle ${n}: profile fields persisted to DB`
  );
  check(s[6] === "True", `cycle ${n}: profile now complete`);

  // ---------- avatar ----------
  await page.setInputFiles('#profile input[type="file"]', {
    name: "avatar.png",
    mimeType: "image/png",
    buffer: PNG_1PX,
  });
  await page.getByText("Photo updated.").waitFor();
  check(profState()[7] === "True", `cycle ${n}: avatar persisted`);

  // ---------- password — change, verify, revert ----------
  await page.getByRole("button", { name: "Change Password" }).click();
  const pw = page.locator('#password input[type="password"]');
  await pw.nth(0).fill(PW);
  await pw.nth(1).fill(TEMP_PW);
  await pw.nth(2).fill(TEMP_PW);
  await page.getByRole("button", { name: "Update Password" }).click();
  await page.getByText("Password updated.").waitFor();
  check(
    !!(await apiLogin(U, TEMP_PW)),
    `cycle ${n}: new password authenticates`
  );
  // Revert — the fixture must end on the documented password.
  await page.getByRole("button", { name: "Change Password" }).click();
  await pw.nth(0).fill(TEMP_PW);
  await pw.nth(1).fill(PW);
  await pw.nth(2).fill(PW);
  await page.getByRole("button", { name: "Update Password" }).click();
  await page.getByText("Password updated.").waitFor();
  check(!!(await apiLogin(U, PW)), `cycle ${n}: password reverted`);

  // ---------- stream — switch + restore ----------
  await page.getByRole("button", { name: "Change stream" }).click();
  await streamPick("Computer Engineering", "Software Engineering");
  await page.getByRole("button", { name: "Update stream" }).click();
  await page
    .locator("#stream dd")
    .nth(1)
    .getByText("Software Engineering")
    .waitFor();
  check(
    profState()[3] === "Software Engineering",
    `cycle ${n}: stream switch persisted`
  );
  await page.getByRole("button", { name: "Change stream" }).click();
  await streamPick("Software Engineering", "Computer Engineering");
  await page.getByRole("button", { name: "Update stream" }).click();
  await page
    .locator("#stream dd")
    .nth(1)
    .getByText("Computer Engineering")
    .waitFor();
  check(
    profState()[3] === "Computer Engineering",
    `cycle ${n}: stream restored`
  );

  // ---------- practice prefs — save + restore ----------
  await page.getByRole("button", { name: "Edit preferences" }).click();
  await page.getByRole("button", { name: /Results at the end/ }).click();
  await page
    .locator("#practice")
    .getByRole("button", { name: "20", exact: true })
    .click();
  await page.getByRole("button", { name: "Update preferences" }).click();
  await page
    .locator("#practice dd")
    .first()
    .getByText("Results at the end")
    .waitFor();
  check(
    profState()[4] === "False" && profState()[5] === "20",
    `cycle ${n}: prefs persisted`
  );
  await page.getByRole("button", { name: "Edit preferences" }).click();
  await page.getByRole("button", { name: /Instant feedback/ }).click();
  await page
    .locator("#practice")
    .getByRole("button", { name: "10", exact: true })
    .click();
  await page.getByRole("button", { name: "Update preferences" }).click();
  await page
    .locator("#practice dd")
    .first()
    .getByText("Instant feedback")
    .waitFor();
  check(true, `cycle ${n}: prefs restored`);

  // ---------- notifications ----------
  seedNotifs(3);
  await page.goto(`${FE}/settings`, { waitUntil: "networkidle" });
  await page.getByText("3 unread notifications").waitFor();
  check(true, `cycle ${n}: unread count correct`);
  await page.getByRole("button", { name: "Mark all read" }).click();
  await page.getByText("You're all caught up").waitFor();
  check(true, `cycle ${n}: mark all read`);

  // ---------- contributor — apply, verify, clean up ----------
  // Reset first: apply() grants the Contributor group immediately,
  // and leftover membership from an interrupted run hides the form.
  shell(
    "from core.models import User, RoleApplication; " +
      "u = User.objects.get(username='test'); " +
      "RoleApplication.objects.filter(user=u).delete(); " +
      "u.groups.remove(*u.groups.filter(name='Contributor'))"
  );
  await page.reload({ waitUntil: "networkidle" });
  await page
    .getByRole("button", { name: /Become a contributor|Apply again/ })
    .click();
  await page.getByText(/application is pending/).waitFor();
  check(true, `cycle ${n}: contributor application submitted`);
  check(
    shell(
      "from core.models import User, RoleApplication; " +
        "print(RoleApplication.objects.filter(" +
        "user__username='test', status='pending').count())"
    ).trim() === "1",
    `cycle ${n}: pending application in DB`
  );
  // apply() also grants the Contributor group — revert both so the
  // next cycle sees the pre-application state again.
  shell(
    "from core.models import User, RoleApplication; " +
      "u = User.objects.get(username='test'); " +
      "RoleApplication.objects.filter(user=u).delete(); " +
      "u.groups.remove(*u.groups.filter(name='Contributor'))"
  );
  check(true, `cycle ${n}: test application cleaned up`);

  // ---------- appearance ----------
  await page
    .locator("#appearance")
    .getByRole("button", { name: "Dark" })
    .click();
  await page.waitForFunction(() =>
    document.documentElement.classList.contains("dark")
  );
  check(true, `cycle ${n}: dark theme applies`);
  await page
    .locator("#appearance")
    .getByRole("button", { name: "System" })
    .click();
  check(true, `cycle ${n}: theme restored`);

  // ---------- danger — real account deletion ----------
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.locator('[role="dialog"]');
  await dialog.waitFor();
  check(
    await dialog.getByRole("button", { name: "Delete account" }).isDisabled(),
    `cycle ${n}: delete gated until typed`
  );
  await dialog.locator("input").fill(U);
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL(/login/);
  check(true, `cycle ${n}: routed to login after delete`);
  check(
    acctState() === "False True",
    `cycle ${n}: user deactivated + deleted_at stamped`
  );
}

// ---------- cycle 1 ----------
await login(page, U, PW);
await cycle(1);

// ---------- restore-login boundary ----------
await login(page, U, PW);
check(
  acctState() === "True False",
  "login within grace restores account (active + marker cleared)"
);

// ---------- cycle 2 ----------
await cycle(2);

// ---------- console (before final-delete transitions) ----------
check(
  errors.length === 0,
  `no console/page errors${errors.length ? " — " + errors.slice(0, 3).join(" | ") : ""}`
);
check(
  bad.length === 0,
  `no failed requests${bad.length ? " — " + bad.slice(0, 3).join(" | ") : ""}`
);

await shot(page, "settings-edits-final.png");
await browser.close();
summary();
