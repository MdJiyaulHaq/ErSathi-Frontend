/**
 * ui-smoke-home — dashboard verification in four scenarios:
 *  1. anonymous        → AuthGate redirects to /login, clean console
 *  2. privileged user  → ui_student (Contributor+CM): every rendered
 *    number checked against live API truth, links + CTA navigation,
 *    dark-mode round-trip, console/network hygiene
 *  3. plain student    → test5: zero-state tiles, empty-state copy,
 *    contributor apply card
 *  4. mobile 390px     → no horizontal overflow
 *
 * Run: node scripts/ui-smoke-home.mjs  (needs FE :3000 + BE :8000)
 */
import { chromium } from "playwright";
import {
  apiGet,
  apiLogin,
  attach,
  FE,
  check,
  login,
  shell,
  shot,
  summary,
} from "./_harness.mjs";

// ================= helpers ==============================================

/** The same self-scoped fetches the dashboard makes — the rendered
 *  page is only trustworthy measured against the truth it was given. */
const apiTruth = async (username) => {
  const access = await apiLogin(username);
  const me = await apiGet(access, "/auth/users/me/");
  const [streaks, today, allTime, weekly, courses, prof, contrib] =
    await Promise.all([
      apiGet(access, `/gamification/streaks/?user=${me.id}`),
      apiGet(access, "/progress/study-goals/today/"),
      apiGet(
        access,
        `/gamification/leaderboard/?period=all_time&user=${me.id}`
      ),
      apiGet(access, "/gamification/leaderboard/?period=weekly&page_size=500"),
      apiGet(
        access,
        `/progress/chapter-progress/?ordering=-last_accessed&user=${me.id}&page_size=500`
      ),
      apiGet(access, "/student-profiles/me/"),
      apiGet(access, "/role-applications/me/"),
    ]);
  const weeklyRows = weekly?.results ?? [];
  const rankIdx = weeklyRows.findIndex((r) => r.user === me.id);
  return {
    me,
    expected: {
      name: prof?.first_name || me.first_name || me.username,
      streak: String(streaks?.results?.[0]?.current_count ?? 0),
      xp: String(allTime?.results?.[0]?.total_points ?? 0),
      today,
      goal: today ? `${today.answered} / ${today.target}` : "—",
      rank: rankIdx >= 0 ? `#${rankIdx + 1}` : "—",
      leaders: weeklyRows.slice(0, 3),
      courses: (courses?.results ?? [])
        .filter((c) => c.completion_percentage < 100)
        .slice(0, 3),
      isContributor: Boolean(
        contrib?.is_contributor ||
          contrib?.is_verified_contributor ||
          contrib?.is_content_manager
      ),
      pendingApply: (contrib?.applications ?? []).some(
        (a) => a.target_role === "contributor" && a.status === "pending"
      ),
    },
  };
};

/** Stat tile: the label <p> scopes the tile, the value is its first <p>. */
const tileValue = (page) => async (label) =>
  (
    await page
      .locator("div.rounded-2xl", {
        has: page.getByText(label, { exact: true }),
      })
      .locator("p")
      .first()
      .textContent()
  )?.trim();

/** Real award path — Point → signal → Leaderboard materialization. */
const awardPoints = (username, value) =>
  shell(
    `from gamification.models import Point; ` +
      `from core.models import User; ` +
      `u=User.objects.get(username='${username}'); ` +
      `Point.objects.create(user=u, value=${value}, type='SYSTEM')`
  );

const setPassword = (username, pw = "Test1234!") =>
  shell(
    `from core.models import User; ` +
      `u=User.objects.get(username='${username}'); ` +
      `u.set_password('${pw}'); u.save()`
  );

// ---------- fixtures & API truth -----------------------------------------
// +5 XP puts ui_student below the 10-row leaderboard page — without a
// real weekly row the rank tile shows "—" and proves nothing.
awardPoints("ui_student", 5);
// test5 needs the shared smoke password to log in through the form.
setPassword("test5");

const { me, expected } = await apiTruth("ui_student");
const { expected: expected5 } = await apiTruth("test5");
console.log(
  `ui_student truth — name=${expected.name} streak=${expected.streak} ` +
    `xp=${expected.xp} goal=${expected.goal} rank=${expected.rank} ` +
    `courses=${expected.courses.length} leaders=${expected.leaders.length} ` +
    `contributor=${expected.isContributor}`
);
console.log(
  `test5 truth — name=${expected5.name} streak=${expected5.streak} ` +
    `xp=${expected5.xp} goal=${expected5.goal} courses=${expected5.courses.length}`
);

const browser = await chromium.launch();

// ---------- anonymous -------------------------------------------------
console.log("== anonymous ==");
{
  const err = [];
  const bad = [];
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  attach(p, err, bad);
  await p.goto(`${FE}/`, { waitUntil: "domcontentloaded" });
  await p.waitForURL("**/login**", { timeout: 15000 });
  check(p.url().includes("/login"), "anon / → redirected to /login");
  await p.waitForTimeout(600);
  check(err.length === 0, `anon console clean${err.length ? " — " + err.join(" | ") : ""}`);
  await ctx.close();
}

// ---------- authenticated dashboard ------------------------------------
console.log("== dashboard ==");
const errors = [];
const bad = [];
const ctx = await browser.newContext();
const p = await ctx.newPage();
p.setDefaultTimeout(15000);
attach(p, errors, bad);
await login(p, "ui_student");

// Slow-network: the skeleton must render instead of default-value flash.
await p.route("**/api/v1/**", async (route) => {
  await new Promise((r) => setTimeout(r, 1500));
  await route.continue().catch(() => {}); // aborted in-flight → already handled
});
await p.goto(`${FE}/`, { waitUntil: "domcontentloaded" });
const skels = p.locator('div[class*="animate-pulse"]');
await skels.first().waitFor();
check(
  (await skels.count()) >= 8,
  `skeleton blocks render while API delayed (got ${await skels.count()})`
);
await shot(p, "home-skeleton");
await p.unroute("**/api/v1/**");
await p.waitForLoadState("networkidle");
await p.waitForTimeout(1500);
await shot(p, "home-desktop");
check((await skels.count()) === 0, "skeleton replaced by real data");

// greeting
const h1 = (await p.locator("h1").first().textContent())?.trim() ?? "";
check(
  new RegExp(`Good (morning|afternoon|evening), ${expected.name}`).test(h1),
  `greeting → "${h1}"`
);

// stat tiles
const tile = tileValue(p);
const streakV = await tile("Day streak");
check(streakV === expected.streak, `Day streak = ${expected.streak} (got "${streakV}")`);
const xpV = await tile("Total XP");
check(xpV === expected.xp, `Total XP = ${expected.xp} (got "${xpV}")`);
const goalV = await tile("Today's goal");
check(goalV === expected.goal, `Today's goal = ${expected.goal} (got "${goalV}")`);
const rankV = await tile("Weekly rank");
check(rankV === expected.rank, `Weekly rank = ${expected.rank} (got "${rankV}")`);

// daily-goal card
const goalCard = p.locator("section", {
  has: p.getByRole("heading", { name: "Daily goal" }),
});
const today = expected.today;
if (today) {
  check(
    await goalCard
      .getByText(`${today.answered} of ${today.target} questions`)
      .isVisible(),
    `goal line "${today.answered} of ${today.target} questions"`
  );
  check(
    await goalCard.getByText(`${today.remaining} remaining`).isVisible(),
    `goal "${today.remaining} remaining"`
  );
  check(
    await goalCard
      .getByText(today.goal_met ? "Goal met" : "On track")
      .isVisible(),
    `goal badge "${today.goal_met ? "Goal met" : "On track"}"`
  );
  const style = await goalCard
    .locator("div.h-full.rounded-full")
    .first()
    .getAttribute("style");
  const expPct =
    today.target > 0
      ? Math.min(100, Math.round((today.answered / today.target) * 100))
      : 0;
  check((style ?? "").includes(`${expPct}%`), `goal bar ${expPct}% (style="${style}")`);
}

// continue learning
const courseSec = p.locator("section", {
  has: p.getByRole("heading", { name: "Continue learning" }),
});
if (expected.courses.length === 0) {
  check(
    await courseSec.getByText(/No chapters in progress/).isVisible(),
    "courses empty state shown"
  );
} else {
  const links = courseSec.locator("a[href^='/practice?chapter=']");
  check(
    (await links.count()) === expected.courses.length,
    `course rows = ${expected.courses.length} (got ${await links.count()})`
  );
  for (const c of expected.courses) {
    const row = courseSec.locator(`a[href='/practice?chapter=${c.chapter}']`);
    check(await row.isVisible(), `course row link → chapter ${c.chapter}`);
    const txt = (await row.textContent()) ?? "";
    check(
      txt.includes(c.chapter_title) && txt.includes(`${c.completion_percentage}%`),
      `course row "${c.chapter_title}" ${c.completion_percentage}%`
    );
  }
}
check(
  await courseSec.locator("a[href='/practice']").isVisible(),
  "'View all' → /practice"
);

// weekly leaders
const leadSec = p.locator("section", {
  has: p.getByRole("heading", { name: /week.*leaders/i }),
});
if (expected.leaders.length === 0) {
  check(
    await leadSec.getByText(/No one has scored this week/).isVisible(),
    "leaders empty state shown"
  );
} else {
  const lrows = leadSec.locator("li");
  check(
    (await lrows.count()) === expected.leaders.length,
    `leader rows = ${expected.leaders.length} (got ${await lrows.count()})`
  );
  for (let i = 0; i < expected.leaders.length; i++) {
    const exp = expected.leaders[i];
    const txt = (await lrows.nth(i).textContent()) ?? "";
    const nameOk = txt.includes(exp.user === me.id ? "You" : exp.user_name);
    check(
      nameOk && txt.includes(`${exp.total_points} XP`),
      `leader #${i + 1} "${exp.user_name}" ${exp.total_points}XP`
    );
  }
}
check(
  await leadSec.locator("a[href='/leaderboard']").isVisible(),
  "'Full board' → /leaderboard"
);

// contributor card — state depends on the user's role applications
const contribCard = p.locator("section", {
  has: p.locator("a[href='/contribute'], a[href^='/settings#contributor']"),
});
if (expected.isContributor) {
  check(
    await contribCard
      .locator("h2")
      .filter({ hasText: "Contributor" })
      .isVisible(),
    "contributor card → contributor state"
  );
  check(
    await contribCard.locator("a[href='/contribute']").isVisible(),
    "contributor card → /contribute"
  );
} else {
  check(
    await p.locator("section a[href^='/settings#contributor']").isVisible(),
    "contributor card → apply link"
  );
}

// activity heatmap — GitHub-style contribution grid
check(
  await p.locator('[data-testid="activity-grid"] svg.react-activity-calendar__calendar').isVisible(),
  "activity heatmap (SVG calendar) renders"
);

// hero CTA navigates
const hero = p.locator("section a[href='/practice']").filter({
  hasText: "Continue practicing",
});
check(await hero.isVisible(), "hero 'Continue practicing' visible");
await hero.click();
await p.waitForURL("**/practice**", { timeout: 15000 });
check(p.url().includes("/practice"), "hero CTA navigates → /practice");
await p.goto(`${FE}/`, { waitUntil: "networkidle" });
await p.waitForTimeout(800);

// dark mode — ThemeToggle flips .dark on <html>, persists to storage
const darkBtn = p.getByRole("button", { name: "Switch to dark mode" });
check(await darkBtn.isVisible(), "theme toggle visible");
await darkBtn.click();
check(
  await p.evaluate(() => document.documentElement.classList.contains("dark")),
  "dark mode applies .dark to <html>"
);
check(
  await p.getByRole("button", { name: "Switch to light mode" }).isVisible(),
  "toggle label flips to 'Switch to light mode'"
);
await shot(p, "home-dark");
await p.getByRole("button", { name: "Switch to light mode" }).click();
check(
  await p.evaluate(() => !document.documentElement.classList.contains("dark")),
  "light mode restores"
);

// hygiene across the whole authenticated session
check(
  errors.length === 0,
  `no console/page errors${errors.length ? " — " + errors.slice(0, 3).join(" | ") : ""}`
);
check(
  bad.length === 0,
  `no failed/4xx requests${bad.length ? " — " + bad.slice(0, 5).join(" | ") : ""}`
);
await ctx.close();

// ---------- plain student: empty states + apply card --------------------
console.log("== plain student ==");
{
  const err = [];
  const bad = [];
  const ctx5 = await browser.newContext();
  const p5 = await ctx5.newPage();
  p5.setDefaultTimeout(15000);
  attach(p5, err, bad);
  await login(p5, "test5");
  await p5.goto(`${FE}/`, { waitUntil: "networkidle" });
  await p5.waitForTimeout(1500);
  await shot(p5, "home-plain-student");

  const h15 = (await p5.locator("h1").first().textContent())?.trim() ?? "";
  check(
    new RegExp(`Good (morning|afternoon|evening), ${expected5.name}`).test(h15),
    `plain greeting → "${h15}"`
  );

  const tile5 = tileValue(p5);
  check((await tile5("Day streak")) === expected5.streak, `plain Day streak = ${expected5.streak}`);
  check((await tile5("Total XP")) === expected5.xp, `plain Total XP = ${expected5.xp}`);
  check((await tile5("Today's goal")) === expected5.goal, `plain Today's goal = ${expected5.goal}`);
  check((await tile5("Weekly rank")) === "—", `plain Weekly rank = "—"`);

  // empty continue-learning copy
  const courseSec5 = p5.locator("section", {
    has: p5.getByRole("heading", { name: "Continue learning" }),
  });
  if (expected5.courses.length === 0) {
    check(
      await courseSec5
        .getByText(/No chapters in progress yet — start practicing/)
        .isVisible(),
      "empty courses copy shown"
    );
    check(
      (await courseSec5.locator("a[href^='/practice?chapter=']").count()) === 0,
      "no course rows rendered for empty state"
    );
  }

  // contributor card → apply state → /settings#contributor
  const apply = p5.locator("section a[href^='/settings#contributor']");
  if (!expected5.pendingApply) {
    check(await apply.isVisible(), "apply link → /settings#contributor");
    check(
      await p5.getByText("Know this subject well?").isVisible(),
      "apply-card heading shown"
    );
  }

  check(
    err.length === 0,
    `plain console clean${err.length ? " — " + err.slice(0, 3).join(" | ") : ""}`
  );
  check(
    bad.length === 0,
    `plain no failed/4xx${bad.length ? " — " + bad.slice(0, 5).join(" | ") : ""}`
  );
  await ctx5.close();
}

// ---------- mobile viewport --------------------------------------------
console.log("== mobile ==");
{
  const err = [];
  const bad2 = [];
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const m = await mctx.newPage();
  attach(m, err, bad2);
  await login(m, "ui_student");
  await m.goto(`${FE}/`, { waitUntil: "networkidle" });
  await m.waitForTimeout(1000);
  const sw = await m.evaluate(() => document.documentElement.scrollWidth);
  check(sw <= 390, `no horizontal overflow @390px (scrollWidth=${sw})`);
  check(await m.locator("h1").first().isVisible(), "mobile hero renders");
  check(err.length === 0, `mobile console clean${err.length ? " — " + err.join(" | ") : ""}`);
  await shot(m, "home-mobile");
  await mctx.close();
}

await browser.close();
summary();
