/**
 * UI smoke — /materials (study-materials catalog).
 *
 * Covers: render + API-truth card count, type segmented filter,
 * subject→chapter chip drill-down, debounced search + empty state,
 * CTA labels (Watch/Download/Open — the non-video-external regression),
 * bookmark toggle, Load more pagination, and the student-facing
 * scoping (inactive rows + foreign-program syllabi must not leak —
 * contrasted against the privileged catalog via API).
 *
 * Seeds synthetic materials through manage.py and deletes them after.
 * Uses test5 — a PLAIN student; the whole point of the scoping checks
 * is that non-privileged users get the filtered queryset.
 *
 * Run:  node scripts/ui-smoke-materials.mjs
 * Needs: next dev :3000, backend :8000, fixture users test5/ui_student.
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

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(20000);
const errors = [];
const bad = [];
attach(page, errors, bad);

// A material card is the only <li> that owns a bookmark button or an
// external link — skeleton <li>s and any nav lists are filtered out.
const cards = () =>
  page.locator("ul li").filter({
    has: page.locator(
      "a[target='_blank'], button[aria-label='Bookmark'], " +
        "button[aria-label='Remove bookmark']"
    ),
  });

// The catalog refetches on every filter change — wait for THAT
// response instead of guessing at DOM timing.
const refetch = () =>
  page.waitForResponse(
    (r) => r.url().includes("/api/v1/study-materials/") && r.status() === 200
  );

// ---------- seed ----------
// One JSON dump drives every later assertion: ids + the labels the UI
// will actually render (subject chip name, chapter chip text).
const seed = JSON.parse(
  shell(
    "import json; " +
      "from study_materials.models import StudyMaterial; " +
      "from taxonomy.models import Chapter, Program, Field; " +
      "from taxonomy.models import Subject; " +
      "from core.models import User; " +
      "from django.contrib.auth.models import Group; " +
      "ch = Chapter.objects.get(id=34); " +
      "sub = ch.subject; " +
      "used = set(StudyMaterial.objects.values_list('subject_id', flat=True)) | " +
      "set(StudyMaterial.objects.filter(chapter__isnull=False)" +
      ".values_list('chapter__subject_id', flat=True)); " +
      "empty_sub = Subject.objects.filter(" +
      "programs=Program.objects.get(code='COMP'))" +
      ".exclude(id__in=used).order_by('id').first(); " +
      "ext = StudyMaterial.objects.create(title='SMOKE ext-only note', " +
      "material_type='NOTE', subject=sub, " +
      "external_url='https://example.com/ext-note'); " +
      "ina = StudyMaterial.objects.create(title='SMOKE inactive', " +
      "material_type='NOTE', subject=sub, is_active=False, " +
      "external_url='https://example.com/inactive'); " +
      "med_field = Field.objects.get(name='Medical'); " +
      "mbbs, made = Program.objects.get_or_create(" +
      "code='SMOKE-MBBS', defaults={'name': 'SMOKE MBBS', 'field': med_field}); " +
      "cm, _ = User.objects.get_or_create(username='ui_smoke_materials_cm', " +
      "defaults={'email': 'ui_smoke_materials_cm@example.com'}); " +
      "cm.set_password('Test1234!'); cm.save(); " +
      "Group.objects.get_or_create(name='Content Managers')[0].user_set.add(cm); " +
      "sy = StudyMaterial.objects.create(title='SMOKE foreign syllabus', " +
      "material_type='SYLLABUS', program=mbbs, " +
      "external_url='https://example.com/foreign'); " +
      "pads = [StudyMaterial.objects.create(title=f'SMOKE pad {i}', " +
      "material_type='NOTE', chapter=ch, " +
      "external_url='https://example.com/pad') for i in range(10)]; " +
      "print(json.dumps({'ext': ext.id, 'ina': ina.id, 'sy': sy.id, " +
      "'mbbs': mbbs.id, 'mbbs_made': made, 'pads': [p.id for p in pads], " +
      "'sub_id': sub.id, 'sub_name': sub.name, " +
      "'empty_sub': empty_sub.name if empty_sub else None, " +
      "'ch_id': ch.id, 'ch_label': f'Ch {ch.chapter_number} · {ch.title}'}))"
  )
);
console.log("seed:", JSON.stringify(seed));

const cleanup = () =>
  shell(
    "from study_materials.models import StudyMaterial; " +
      "from taxonomy.models import Program; " +
      // Title-prefix delete covers THIS run's seeds AND leftovers
      // from any crashed run (self-healing).
      "StudyMaterial.objects.filter(title__startswith='SMOKE').delete(); " +
      // SMOKE-prefixed program is always ours — delete it whether or
      // not this run created it (self-heals after a crashed run).
      "Program.objects.filter(code='SMOKE-MBBS').delete(); " +
      "from core.models import User; " +
      "User.objects.filter(username='ui_smoke_materials_cm').delete()"
  );

// ---------- login + render ----------
await login(page, "test5");
await page.goto(`${FE}/materials`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Materials", level: 1 }).waitFor();
check(true, "materials page renders");

// API truth for THIS user (test5 is non-privileged → filtered queryset).
const t5 = await apiLogin("test5");
const truth = await apiGet(t5, "/study-materials/?page_size=100");
check(
  truth.results.every((r) => r.is_active),
  "API returns only active materials to student"
);
check(
  !truth.results.some((r) => r.id === seed.ina),
  "inactive material absent from student API"
);
check(
  !truth.results.some((r) => r.id === seed.sy),
  "foreign-program syllabus absent from student API"
);
check(
  truth.results.some((r) => r.id === seed.ext),
  "external-only note present"
);

check(
  (await cards().count()) === Math.min(truth.results.length, 24),
  `page 1 renders up to 24 cards (API truth: ${truth.results.length})`
);
check(
  truth.results.every(
    (material) =>
      material.bookmark_id === null || typeof material.bookmark_id === "string"
  ),
  "materials API supplies bookmark state"
);
check(
  (await page.evaluate(
    () =>
      performance
        .getEntriesByType("resource")
        .filter((entry) => entry.name.includes("/api/v1/bookmarks/")).length
  )) === 0,
  "material cards do not issue per-item bookmark lookups"
);
const profileReads = () =>
  page.evaluate(
    () =>
      performance
        .getEntriesByType("resource")
        .filter((entry) => entry.name.includes("/student-profiles/me/")).length
  );
const profileReadCount = await profileReads();
check(profileReadCount === 1, "concurrent page profile reads are deduplicated");

// ---------- type segmented filter ----------
await Promise.all([
  refetch(),
  page.getByRole("button", { name: "Videos", exact: true }).click(),
]);
const videoTruth = await apiGet(t5, "/study-materials/?material_type=VIDEO&page_size=100");
check(
  (await cards().count()) === videoTruth.results.length,
  `Videos filter → ${videoTruth.results.length} video cards`
);
check(
  (await page.getByRole("link", { name: /Watch/ }).count()) ===
    videoTruth.results.length,
  "every video card renders Watch"
);

await Promise.all([
  refetch(),
  page.getByRole("button", { name: "Syllabus", exact: true }).click(),
]);
const syTruth = await apiGet(t5, "/study-materials/?material_type=SYLLABUS&page_size=100");
check(
  (await cards().count()) === syTruth.results.length,
  "Syllabus filter shows only own-program syllabi"
);
const syCard = cards().first();
const syProg = syTruth.results[0]?.program_title;
// Chip is a <span> — the card title <p> can contain the same words.
check(
  !!syProg &&
    (await syCard.locator("span").getByText(syProg).count()) === 1,
  `syllabus card carries its program badge (${syProg})`
);

await Promise.all([
  refetch(),
  page.getByRole("button", { name: "All", exact: true }).click(),
]);

// ---------- CTA labels ----------
check(
  (await page.getByRole("link", { name: "Open" }).count()) >= 1,
  "external-only NOTE renders Open (not Watch) — isVideo regression"
);

// ---------- subject → chapter drill ----------
await Promise.all([
  refetch(),
  page.getByRole("button", { name: seed.sub_name, exact: true }).click(),
]);
const subTruth = await apiGet(t5, `/study-materials/?subject=${seed.sub_id}&page_size=100`);
check(
  (await cards().count()) === Math.min(subTruth.results.length, 24),
  `subject chip filters (${subTruth.results.length} in API)`
);

await Promise.all([
  refetch(),
  page.getByRole("button", { name: seed.ch_label, exact: true }).click(),
]);
const chTruth = await apiGet(t5, `/study-materials/?chapter=${seed.ch_id}&page_size=100`);
check(
  (await cards().count()) === chTruth.results.length,
  `chapter chip filters (${chTruth.results.length} in API)`
);

// ---------- badge chips on a known card ----------
// Under ?chapter=34 the card is always rendered (11 rows < 24).
// Chips come from serializer convenience fields — assert API truth.
const m19 = chTruth.results.find((r) =>
  r.title.includes("Limits and Continuity")
);
// Full title — "Limits and Continuity" alone is every card's chapter
// chip; only the real card carries the complete title string.
const m19Card = cards().filter({ hasText: m19.title });
// Chips are <span>s; the title <p> may share their text — scope to span.
const chip = (t) => m19Card.locator("span").getByText(t, { exact: true });
// "Note" is the DOM text — the ALL-CAPS look is a CSS uppercase class.
check(
  (await m19Card.getByText("Note", { exact: true }).count()) === 1,
  "type badge renders"
);
check(
  (await chip(m19.subject_title).count()) === 1,
  `resolved subject chip renders (${m19.subject_title})`
);
check(
  (await chip(m19.chapter_title).count()) === 1,
  `chapter chip renders (${m19.chapter_title})`
);
check(
  !!m19.extension && (await chip(m19.extension).count()) === 1,
  `extension chip renders (${m19.extension})`
);
// m19 is file-backed — its CTA is Download (file-less cards never see it).
check(
  !!m19.file &&
    (await m19Card.getByRole("link", { name: /Download/ }).count()) === 1,
  "file-backed card renders Download"
);

// A program subject with zero materials → the empty state.
const emptyChip = seed.empty_sub
  ? page.getByRole("button", { name: seed.empty_sub, exact: true })
  : null;
if (emptyChip && (await emptyChip.count()) === 1) {
  await Promise.all([refetch(), emptyChip.click()]);
  await page.getByText("Nothing found").waitFor();
  check(true, `empty-subject chip → empty state (${seed.empty_sub})`);
} else {
  check(true, "no empty subject in program — state untested here");
}

await Promise.all([
  refetch(),
  page.getByRole("button", { name: "All subjects", exact: true }).click(),
]);

// ---------- search debounce ----------
// 300ms debounce: rapid keystrokes collapse into ONE catalog fetch.
let fetches = 0;
const counter = (r) => {
  if (r.url().includes("/api/v1/study-materials/")) fetches++;
};
page.on("request", counter);
const box = page.getByPlaceholder("Search materials…");
await box.pressSequentially("abc", { delay: 60 });
await refetch();
await page.waitForTimeout(400); // let any extra debounce windows fire
check(fetches === 1, `keystrokes debounced to 1 fetch (got ${fetches})`);
page.off("request", counter);
await Promise.all([refetch(), box.fill("")]);

// ---------- search ----------
await Promise.all([
  refetch(),
  page.getByPlaceholder("Search materials…").fill("Limits and Continuity"),
]);
const searchTruth = await apiGet(t5, "/study-materials/?search=Limits%20and%20Continuity&page_size=100");
check(
  (await cards().count()) === searchTruth.results.length,
  "search narrows to API-truth count"
);

await Promise.all([
  refetch(),
  page.getByPlaceholder("Search materials…").fill("zzz-no-such-material"),
]);
await page.getByText("Nothing found").waitFor();
check(true, "empty state on no-match search");
await Promise.all([
  refetch(),
  page.getByPlaceholder("Search materials…").fill(""),
]);

// Older search responses must not replace the results for a newer query.
const raceRoute = async (route) => {
  const url = new URL(route.request().url());
  if (url.searchParams.get("search") === "Limits and Continuity") {
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  await route.continue();
};
await page.route("**/api/v1/study-materials/**", raceRoute);
const oldSearchRequest = page.waitForRequest((request) => {
  const url = new URL(request.url());
  return (
    url.pathname.endsWith("/study-materials/") &&
    url.searchParams.get("search") === "Limits and Continuity"
  );
});
await box.fill("Limits and Continuity");
await oldSearchRequest;
const latestSearchResponse = page.waitForResponse((response) => {
  const url = new URL(response.url());
  return (
    url.pathname.endsWith("/study-materials/") &&
    url.searchParams.get("search") === "zzz-no-such-material" &&
    response.status() === 200
  );
});
await box.fill("zzz-no-such-material");
await latestSearchResponse;
await page.waitForTimeout(1300);
check(
  (await cards().count()) === 0 &&
    (await page.getByText("Nothing found").count()) === 1,
  "late prior search cannot overwrite the latest empty results"
);
await page.unroute("**/api/v1/study-materials/**", raceRoute);
await Promise.all([refetch(), box.fill("")]);

// ---------- load more (seeds pushed catalog past page_size=24) ----------
const allTruth = await apiGet(t5, "/study-materials/?page_size=100");
if (allTruth.results.length > 24) {
  await page.getByRole("button", { name: "Load more" }).click();
  // The appended page brings the last expected card into the DOM.
  await page
    .locator("ul li")
    .nth(allTruth.results.length - 1)
    .waitFor();
  check(
    (await cards().count()) === allTruth.results.length,
    `Load more appends (${allTruth.results.length} total)`
  );
  check(
    (await page.getByRole("button", { name: "Load more" }).count()) === 0,
    "Load more hides when exhausted"
  );
} else {
  check(true, `catalog fits one page (${allTruth.results.length}) — skip`);
  check(true, "Load more not applicable");
}

// ---------- bookmark persistence ----------
await page.getByRole("button", { name: "Bookmark" }).first().click();
await page.getByRole("button", { name: "Remove bookmark" }).first().waitFor();
check(true, "bookmark toggles on");
await page.reload({ waitUntil: "networkidle" });
await page.getByRole("button", { name: "Remove bookmark" }).waitFor();
check(true, "bookmark survives reload (server-persisted)");
await page.getByRole("button", { name: "Remove bookmark" }).click();
await page.waitForFunction(
  () => !document.querySelector("button[aria-label='Remove bookmark']")
);
check(true, "bookmark toggles off");

// ---------- privileged contrast (temporary Content Manager fixture) ----------
const priv = await apiLogin("ui_smoke_materials_cm");
const privTruth = await apiGet(priv, "/study-materials/?page_size=100");
check(
  privTruth.results.some((r) => r.id === seed.ina),
  "privileged still sees inactive row (curation view)"
);
check(
  privTruth.results.some((r) => r.id === seed.sy),
  "privileged still sees foreign-program syllabus"
);

await page.getByRole("link", { name: "Exams", exact: true }).click();
await page.getByRole("heading", { name: "Exams", level: 1 }).waitFor();
await page.getByRole("link", { name: "Materials", exact: true }).click();
await page.getByRole("heading", { name: "Materials", level: 1 }).waitFor();
await cards().first().waitFor();
check(
  (await profileReads()) === profileReadCount,
  "profile data is reused during in-app navigation"
);

// ---------- cleanup + console ----------
cleanup();
check(
  shell(
    "from study_materials.models import StudyMaterial; " +
      "print(StudyMaterial.objects.filter(title__startswith='SMOKE').count())"
  ).trim() === "0",
  "seed materials cleaned up"
);
check(
  errors.length === 0,
  `no console/page errors${errors.length ? " — " + errors.slice(0, 3).join(" | ") : ""}`
);
check(
  bad.length === 0,
  `no failed requests${bad.length ? " — " + bad.slice(0, 3).join(" | ") : ""}`
);

await shot(page, "materials-final.png");
await browser.close();
summary();
