/**
 * UI smoke — settings page.
 *
 *   1. Sections + nav rail render
 *   2. Profile summary → edit → cancel; avatar upload
 *   3. Password editor mismatch note + cancel
 *   4. Stream summary + editor open/cancel
 *   5. Practice prefs save → summary reflects → restore
 *   6. Contributor card (CM state) + Contribute link
 *   7. Notifications: >PAGE_SIZE unread regression — count must come
 *      from /unread_count/, not page-1 results — then mark-all-read
 *   8. Appearance applies theme/zoom instantly, then restores
 *   9. Danger dialog requireText gate (never actually deletes)
 *  10. Hash deep-link scroll + rail click scrollspy
 *  11. API-load failure/retry paths + profile creation recovery
 *
 * Run:  npm run test:ui:settings
 * Needs: next dev on :3000, backend on :8000, ui_student fixture.
 */
import { chromium } from "playwright";
import {
  FE,
  apiGet,
  apiLogin,
  shell,
  check,
  shot,
  summary,
  login,
  attach,
} from "./_harness.mjs";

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

// ---------- 1. Login + render ----------
console.log("== render ==");
await login(page, "ui_student");
await page.goto(`${FE}/settings`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Settings", level: 1 }).waitFor();
check(true, "Settings page renders");

for (const id of [
  "profile",
  "password",
  "stream",
  "practice",
  "contributor",
  "notifications",
  "appearance",
  "about",
]) {
  check((await page.locator(`#${id}`).count()) === 1, `section #${id} present`);
}
check(
  (await page.locator('nav[aria-label="Settings sections"] a').count()) === 6,
  "nav rail shows all 6 groups"
);

// ---------- 2. Profile ----------
console.log("== profile ==");
// ui_student's profile is complete → collapsible summary + edit toggle.
await page.getByRole("button", { name: "Edit Profile" }).waitFor();
check(true, "profile shows collapsible summary");
await page.getByRole("button", { name: "Edit Profile" }).click();
await page.locator("#profile input:not([type=file])").first().waitFor();
check(true, "profile editor opens");
check(
  await page.locator("#profile input[required]").count() === 4,
  "profile editor presents required identity fields"
);
await page
  .locator("#profile")
  .getByRole("button", { name: "Cancel" })
  .click();
await page.getByRole("button", { name: "Edit Profile" }).waitFor();
check(true, "cancel restores profile summary");

// Avatar upload — 1px PNG via setInputFiles on the hidden input.
await page.setInputFiles('#profile input[type="file"]', {
  name: "avatar.png",
  mimeType: "image/png",
  buffer: PNG_1PX,
});
await page.getByText("Photo updated.").waitFor();
check(true, "avatar upload succeeds");
await page.waitForFunction(() => {
  const settingsAvatar = document.querySelector("#profile img");
  const topbarAvatar = document.querySelector('header a[aria-label="Profile"] img');
  return settingsAvatar && topbarAvatar &&
    settingsAvatar.getAttribute("src") === topbarAvatar.getAttribute("src");
});
check(true, "topbar avatar updates after photo upload");

// ---------- 3. Password ----------
console.log("== password ==");
await page.getByRole("button", { name: "Change Password" }).click();
const pw = page.locator('#password input[type="password"]');
await pw.first().waitFor();
await pw.nth(0).fill("Test1234!");
await pw.nth(1).fill("newpass123");
await pw.nth(2).fill("different456");
await page.getByRole("button", { name: "Update Password" }).click();
await page.getByText("New passwords don't match.").waitFor();
check(true, "password mismatch shows note");
await page
  .locator("#password")
  .getByRole("button", { name: "Cancel" })
  .click();
await page.getByRole("button", { name: "Change Password" }).waitFor();
check(true, "password cancel restores summary");

// ---------- 4. Stream ----------
console.log("== stream ==");
const program = shell(
  "from core.models import User; " +
    "print(User.objects.get(username='ui_student').student_profile.program.name)"
).trim();
check(
  await page
    .locator("#stream dd")
    .nth(1)
    .evaluate((el, p) => el.textContent.includes(p), program),
  "stream summary shows saved program"
);
await page.getByRole("button", { name: "Change stream" }).click();
check(
  (await page.locator('#stream button[aria-pressed="true"]').count()) >= 1,
  "saved field is pre-selected in stream editor"
);
const savedFieldName = await page
  .locator('#stream button[aria-pressed="true"]')
  .innerText();
await page.locator("#stream").getByRole("button", { name: savedFieldName }).click();
await page.locator('#stream button[aria-haspopup="listbox"]').waitFor();
check(true, "reselecting the current field keeps its programs available");
await page
  .locator("#stream")
  .getByRole("button", { name: "Cancel" })
  .click();
await page.getByRole("button", { name: "Change stream" }).waitFor();
check(true, "stream cancel restores summary");

// ---------- 5. Practice preferences ----------
console.log("== practice prefs ==");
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
check(true, "prefs save reflects in summary");
check(
  (await page.locator("#practice dd").nth(1).textContent()).trim() === "20",
  "session length updated to 20"
);

// Restore defaults — other smokes rely on instant + 10.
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
check(true, "prefs restored to defaults");

// ---------- 6. Contributor ----------
console.log("== contributor ==");
await page.getByText("Content Manager", { exact: true }).waitFor();
check(true, "CM role chip shows");
check(
  (await page.locator('#contributor a[href="/contribute"]').count()) === 1,
  "Contribute workspace link present"
);

// ---------- 7. Notifications — >PAGE_SIZE regression ----------
console.log("== notifications ==");
// PAGE_SIZE is 10 — counting page-1 results would report 10, not 12.
// The section must source the count from /unread_count/.
shell(
  "from core.models import User, Notification; " +
    "u = User.objects.get(username='ui_student'); " +
    "Notification.objects.filter(user=u, is_read=False).update(is_read=True); " +
    "[Notification.objects.create(user=u, type='SYSTEM', " +
    "message=f'smoke {i}') for i in range(12)]"
);
await page.goto(`${FE}/settings`, { waitUntil: "networkidle" });
await page.getByText("12 unread notifications").waitFor();
check(true, "unread count > PAGE_SIZE shows correctly");
await page.getByRole("button", { name: "Mark all read" }).click();
await page.getByText("All notifications read.").waitFor();
check(true, "mark all read works");
await page.getByText("You're all caught up").waitFor();
check(true, "caught-up state shows");

// ---------- 8. Appearance ----------
console.log("== appearance ==");
await page.locator("#appearance").getByRole("button", { name: "Dark" }).click();
await page.waitForFunction(() =>
  document.documentElement.classList.contains("dark")
);
check(true, "dark theme applies instantly");
await page
  .locator("#appearance")
  .getByRole("button", { name: "Large" })
  .click();
await page.waitForFunction(
  () => document.documentElement.style.zoom === "1.08"
);
check(true, "large text applies instantly");
// Restore — theme/zoom persist in localStorage across runs.
await page
  .locator("#appearance")
  .getByRole("button", { name: "System" })
  .click();
await page
  .locator("#appearance")
  .getByRole("button", { name: "Default" })
  .click();
await page.waitForFunction(
  () => document.documentElement.style.zoom === "1"
);
check(true, "appearance restored to defaults");

// ---------- 9. Danger zone — requireText gate ----------
console.log("== danger ==");
await page.getByRole("button", { name: "Delete account" }).click();
const dialog = page.locator('[role="dialog"]');
await dialog.waitFor();
const confirm = dialog.getByRole("button", { name: "Delete account" });
check(await confirm.isDisabled(), "delete confirm gated until typed");
await dialog.locator("input").fill("ui_student");
check(await confirm.isEnabled(), "typing username enables delete");
await dialog.getByRole("button", { name: "Cancel" }).click();
await dialog.waitFor({ state: "detached" });
check(true, "danger dialog cancels cleanly");

// ---------- 10. Hash deep link + rail ----------
console.log("== hash + rail ==");
// Sections mount after the profile fetch — the browser's initial
// anchor scroll misses. The page re-scrolls once loaded.
await page.goto(`${FE}/settings#appearance`, { waitUntil: "networkidle" });
// Bottom sections can't reach the 88px offset when the scroll clamps —
// "in view" is the contract (off-screen at page top, so this proves
// the deep-link scroll actually ran).
await page.waitForFunction(() => {
  const el = document.getElementById("appearance");
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.top < window.innerHeight && r.bottom > 0;
});
check(true, "#appearance deep link scrolls to section");

await page
  .locator('nav[aria-label="Settings sections"] a', { hasText: "Learning" })
  .click();
await page.waitForFunction(() => location.hash === "#stream");
check(true, "rail click sets hash");
await page.waitForFunction(() => {
  const el = document.getElementById("stream");
  return el && el.getBoundingClientRect().top < window.innerHeight;
});
check(true, "rail click scrolls to section");

// ---------- Console ----------
check(
  errors.length === 0,
  `no console/page errors${errors.length ? " — " + errors.slice(0, 3).join(" | ") : ""}`
);
check(
  bad.length === 0,
  `no failed requests${bad.length ? " — " + bad.slice(0, 3).join(" | ") : ""}`
);

// ---------- 11. Recover from Settings data-load failures ----------
console.log("== load failure recovery ==");
let failProfile = true;
const failProfileUntilRetry = async (route) => {
  const url = new URL(route.request().url());
  if (
    failProfile &&
    route.request().method() === "GET" &&
    url.pathname === "/api/v1/student-profiles/me/"
  ) {
    await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/student-profiles/me/**", failProfileUntilRetry);
await page.goto(`${FE}/settings`, { waitUntil: "domcontentloaded" });
await page.getByRole("alert").filter({
  hasText: "Couldn't load your profile",
}).waitFor();
check(true, "profile load failure is distinct and visible");
const profileRetry = page.waitForResponse(
  (response) =>
    response.request().method() === "GET" &&
    new URL(response.url()).pathname === "/api/v1/student-profiles/me/" &&
    response.status() === 200
);
failProfile = false;
await page.getByRole("button", { name: "Try again" }).click();
await profileRetry;
await page.getByRole("button", { name: "Edit Profile" }).waitFor();
check(true, "profile can be retried successfully");
await page.unroute("**/api/v1/student-profiles/me/**", failProfileUntilRetry);

let failFields = true;
const failFieldsUntilRetry = async (route) => {
  const url = new URL(route.request().url());
  if (
    failFields &&
    route.request().method() === "GET" &&
    url.pathname === "/api/v1/fields/"
  ) {
    await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/fields/**", failFieldsUntilRetry);
await page.goto(`${FE}/settings`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Change stream" }).click();
const fieldsAlert = page.locator("#stream [role=alert]");
await fieldsAlert.getByText("Couldn't load study fields.").waitFor();
check(true, "study field load failure is visible");
const fieldsRetryResponse = page.waitForResponse(
  (response) =>
    response.request().method() === "GET" &&
    new URL(response.url()).pathname === "/api/v1/fields/" &&
    response.status() === 200
);
failFields = false;
await fieldsAlert.getByRole("button", { name: "Try again" }).click();
await fieldsRetryResponse;
await page.getByRole("button", { name: "Engineering" }).waitFor();
check(true, "study fields can be retried");
await page.unroute("**/api/v1/fields/**", failFieldsUntilRetry);

let failPrograms = true;
const failProgramsUntilRetry = async (route) => {
  const url = new URL(route.request().url());
  if (
    failPrograms &&
    route.request().method() === "GET" &&
    url.pathname === "/api/v1/programs/"
  ) {
    await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/programs/**", failProgramsUntilRetry);
await page.goto(`${FE}/settings`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Change stream" }).click();
const programAlert = page.locator("#stream [role=alert]");
await programAlert.getByText("Couldn't load your saved study field.").waitFor();
check(true, "saved study field lookup failure is visible");
const programsRetryResponse = page.waitForResponse(
  (response) =>
    response.request().method() === "GET" &&
    new URL(response.url()).pathname === "/api/v1/programs/" &&
    response.status() === 200
);
failPrograms = false;
await programAlert.getByRole("button", { name: "Try again" }).click();
await programsRetryResponse;
await page.waitForFunction(
  (name) =>
    [...document.querySelectorAll('#stream button[aria-haspopup="listbox"]')]
      .some((button) => button.textContent.includes(name)),
  program
);
check(true, "program lookup can be retried");
await page.unroute("**/api/v1/programs/**", failProgramsUntilRetry);

let failFilteredPrograms = true;
const failFilteredProgramsUntilRetry = async (route) => {
  const url = new URL(route.request().url());
  if (
    failFilteredPrograms &&
    route.request().method() === "GET" &&
    url.pathname === "/api/v1/programs/" &&
    url.searchParams.has("field")
  ) {
    await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/programs/**", failFilteredProgramsUntilRetry);
await page.goto(`${FE}/settings`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Change stream" }).click();
const filteredProgramAlert = page.locator("#stream [role=alert]");
await filteredProgramAlert
  .getByText("Couldn't load programs for this field.")
  .waitFor();
check(true, "field-specific program load failure is visible");
const filteredProgramsRetry = page.waitForResponse(
  (response) =>
    response.request().method() === "GET" &&
    new URL(response.url()).pathname === "/api/v1/programs/" &&
    new URL(response.url()).searchParams.has("field") &&
    response.status() === 200
);
failFilteredPrograms = false;
await filteredProgramAlert.getByRole("button", { name: "Try again" }).click();
await filteredProgramsRetry;
await page.waitForFunction(
  (name) =>
    [...document.querySelectorAll('#stream button[aria-haspopup="listbox"]')]
      .some((button) => button.textContent.includes(name)),
  program
);
check(true, "field-specific programs can be retried");
await page.unroute("**/api/v1/programs/**", failFilteredProgramsUntilRetry);

let failContributor = true;
const failContributorUntilRetry = async (route) => {
  const url = new URL(route.request().url());
  if (
    failContributor &&
    route.request().method() === "GET" &&
    url.pathname === "/api/v1/role-applications/me/"
  ) {
    await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/role-applications/me/**", failContributorUntilRetry);
await page.goto(`${FE}/settings`, { waitUntil: "domcontentloaded" });
const contributorAlert = page.locator("#contributor [role=alert]");
await contributorAlert.getByText("Couldn't load contributor status.").waitFor();
check(true, "contributor status load failure is visible");
const contributorRetryResponse = page.waitForResponse(
  (response) =>
    response.request().method() === "GET" &&
    new URL(response.url()).pathname === "/api/v1/role-applications/me/" &&
    response.status() === 200
);
failContributor = false;
await contributorAlert.getByRole("button", { name: "Try again" }).click();
await contributorRetryResponse;
await page.locator("#contributor").getByText("Content Manager", { exact: true }).waitFor();
check(true, "contributor status can be retried");
await page.unroute("**/api/v1/role-applications/me/**", failContributorUntilRetry);

let failUnread = true;
const failUnreadCount = async (route) => {
  const url = new URL(route.request().url());
  if (
    failUnread &&
    route.request().method() === "GET" &&
    url.pathname === "/api/v1/notifications/unread_count/"
  ) {
    await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/notifications/unread_count/**", failUnreadCount);
await page.goto(`${FE}/settings`, { waitUntil: "domcontentloaded" });
const notificationAlert = page.locator("#notifications");
await notificationAlert.getByText("Couldn't load notifications.").waitFor();
check(true, "notification count load failure is visible");
failUnread = false;
const unreadRetryResponse = page.waitForResponse(
  (response) =>
    response.request().method() === "GET" &&
    new URL(response.url()).pathname === "/api/v1/notifications/unread_count/" &&
    response.status() === 200
);
await notificationAlert.getByRole("button", { name: "Try again" }).click();
await unreadRetryResponse;
await notificationAlert.getByText("You're all caught up").waitFor();
check(true, "notification count can be retried");
await page.unroute("**/api/v1/notifications/unread_count/**", failUnreadCount);

const plusOneProfile = async (route) => {
  const url = new URL(route.request().url());
  if (
    route.request().method() === "GET" &&
    url.pathname === "/api/v1/student-profiles/me/"
  ) {
    const response = await route.fetch();
    const profile = await response.json();
    await route.fulfill({
      response,
      body: JSON.stringify({ ...profile, phone: "+14155552671" }),
    });
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/student-profiles/me/**", plusOneProfile);
await page.goto(`${FE}/settings`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Edit Profile" }).click();
const countryPicker = page.locator('#profile button[aria-haspopup="listbox"]');
await countryPicker.getByText("US/CA +1").waitFor();
check(true, "shared +1 calling code is labeled unambiguously");
await page.locator("#profile").getByRole("button", { name: "Cancel" }).click();
await page.unroute("**/api/v1/student-profiles/me/**", plusOneProfile);

const studentToken = await apiLogin("ui_student");
const profileFixture = await apiGet(studentToken, "/student-profiles/me/");
let profileCreated = false;
let profileFetchesAfterCreate = 0;
const missingProfileAndCreate = async (route) => {
  const url = new URL(route.request().url());
  if (
    url.pathname === "/api/v1/student-profiles/me/" &&
    route.request().method() === "GET"
  ) {
    if (profileCreated) profileFetchesAfterCreate += 1;
    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Profile not found." }),
    });
    return;
  }
  if (
    url.pathname === "/api/v1/student-profiles/" &&
    route.request().method() === "POST"
  ) {
    profileCreated = true;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify(profileFixture),
    });
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/student-profiles/**", missingProfileAndCreate);
await page.goto(`${FE}/settings`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Change stream" }).click();
await page.getByRole("button", { name: "Engineering" }).click();
const programPicker = page.locator('#stream button[aria-haspopup="listbox"]');
await programPicker.click();
await page
  .getByRole("option")
  .getByRole("button", { name: program, exact: true })
  .click();
await page.getByRole("button", { name: "Update stream" }).click();
await page.getByText("Study stream updated.").waitFor();
check(true, "new profile creation reports the successful POST result");
check(
  profileCreated && profileFetchesAfterCreate === 0,
  "new profile creation does not depend on a follow-up GET"
);
await page.unroute("**/api/v1/student-profiles/**", missingProfileAndCreate);

let preferenceCreatePayload = null;
let preferenceProfileCreated = false;
let preferenceProfileGetsAfterCreate = 0;
let preferencePatches = 0;
const createProfileForPreferenceSave = async (route) => {
  const url = new URL(route.request().url());
  if (
    route.request().method() === "GET" &&
    url.pathname === "/api/v1/student-profiles/me/"
  ) {
    if (preferenceProfileCreated) preferenceProfileGetsAfterCreate += 1;
    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Profile not found." }),
    });
    return;
  }
  if (
    route.request().method() === "PATCH" &&
    url.pathname === "/api/v1/student-profiles/me/"
  ) {
    preferencePatches += 1;
  }
  if (
    route.request().method() === "POST" &&
    url.pathname === "/api/v1/student-profiles/"
  ) {
    preferenceProfileCreated = true;
    preferenceCreatePayload = route.request().postDataJSON();
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        ...profileFixture,
        program: preferenceCreatePayload.program,
        show_feedback_immediately:
          preferenceCreatePayload.show_feedback_immediately,
        practice_question_count:
          preferenceCreatePayload.practice_question_count,
      }),
    });
    return;
  }
  await route.continue();
};
await page.route("**/api/v1/student-profiles/**", createProfileForPreferenceSave);
await page.goto(`${FE}/settings`, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "Change stream" }).click();
await page.getByRole("button", { name: "Engineering" }).click();
const preferenceProgramPicker = page.locator(
  '#stream button[aria-haspopup="listbox"]'
);
await preferenceProgramPicker.click();
await page
  .getByRole("option")
  .getByRole("button", { name: program, exact: true })
  .click();
await page.getByRole("button", { name: "Edit preferences" }).click();
await page
  .locator("#practice")
  .getByRole("button", { name: /Results at the end/ })
  .click();
await page.locator("#practice").getByRole("button", {
  name: "20",
  exact: true,
}).click();
await page.getByRole("button", { name: "Update preferences" }).click();
await page.getByText("Preference saved.").waitFor();
check(
  preferenceCreatePayload?.show_feedback_immediately === false &&
    preferenceCreatePayload?.practice_question_count === 20,
  "new profile creation includes practice preferences"
);
check(
  preferenceProfileCreated &&
    preferenceProfileGetsAfterCreate === 0 &&
    preferencePatches === 0,
  "preference creation avoids follow-up GET and PATCH"
);
await page.unroute(
  "**/api/v1/student-profiles/**",
  createProfileForPreferenceSave
);

await page.goto(`${FE}/settings`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Settings", level: 1 }).waitFor();
await shot(page, "settings-final.png");
await browser.close();
summary();
