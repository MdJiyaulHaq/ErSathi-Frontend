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
 *
 * Run:  npm run test:ui:settings
 * Needs: next dev on :3000, backend on :8000, ui_student fixture.
 */
import { chromium } from "playwright";
import { FE, shell, check, shot, summary, login, attach } from "./_harness.mjs";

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

await shot(page, "settings-final.png");
await browser.close();
summary();
