# Codebase index

Map of the ErSathi frontend — what lives where, and how the UI smoke
suites are organized.

## Layout

```
src/
  app/              Next.js App Router — one folder per route
  components/       shared UI primitives
  lib/              client helpers (api client, formatting, styling)
scripts/            Playwright smoke suites + shared harness
public/assets/      static assets served at /assets/...
docs/               this file
```

## Routes — `src/app/`

| Route | Purpose |
|---|---|
| `/` | Landing / dashboard |
| `/auth`, `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth flow; register → onboarding |
| `/onboarding` | Post-registration profile + program setup (2 steps) |
| `/practice` | Question practice loop (raw `QuestionAttempt`s) |
| `/exams` | Exam list + timed attempts with two-step submit |
| `/materials` | Study-material browser |
| `/goals` | Study-goal tracking |
| `/bookmarks` | Saved questions |
| `/leaderboard` | Points/streak leaderboards |
| `/profile` | Public profile view |
| `/settings` | Nav-railed settings — profile, password, learning prefs, contributor, notifications, appearance, danger zone |
| `/contribute` | Contributor workspace + Content-Manager review queue |

## Components — `src/components/`

Flat set of shared primitives. `app-shell`, `auth-gate`, `page-header`,
`page-container` frame the chrome; `form-bits`, `select`,
`icon-input`, `segmented-control`, `confirm-dialog` are the form
toolkit; `empty-state`, `skeleton`, `load-more` cover async states;
`theme-toggle`, `notification-bell`, `bookmark-button`,
`contributor-card`, `program-picker`, `profile-form`,
`google-signin-button` are the domain widgets.

Page-local components live next to their route (e.g.
`settings/section.tsx`, `settings/password-section.tsx`) — not in
`components/`.

## Helpers — `src/lib/`

`api.ts` — fetch wrapper with token refresh; `cn.ts`, `styles.ts` —
class utilities; `initials.ts`, `ui-prefs.ts` — display helpers and
device-local prefs (theme, font size).

## Smoke tests — `scripts/`

Custom Playwright suites (no runner framework). Every suite imports
`_harness.mjs` — never duplicate `shell`/`check`/`shot`/`login`.

```
_harness.mjs            FE/BE URLs, Django shell, check/summary,
                        screenshots, login helper
ui-smoke-roles.mjs      contributor role lifecycle + admin flows
ui-smoke-auth.mjs       bad login, logout, route gating, register → onboarding
ui-smoke-practice.mjs   quick practice: answer, submit, exit
ui-smoke-exam.mjs       fixed-section exam: answer, two-step submit, timing
ui-smoke-contribute.mjs review queue: context, approve, reject, student gate
```

| npm script | Suite |
|---|---|
| `test:ui` / `test:ui:all` | all five suites, in order |
| `test:ui:roles` | role + admin chain |
| `test:ui:auth` | auth + register |
| `test:ui:practice` | practice |
| `test:ui:exam` | exam attempt |
| `test:ui:contribute` | review queue |

Every suite cleans up the fixtures it creates; suites are independent
and order-safe. Requires frontend `:3000` + backend `:8000` up.

## Static assets — `public/`

Everything under `public/` is served at the root. Keep the root clean:

- `public/assets/` — images, icons, misc files (currently the starter
  SVG set, pending real brand assets)
- `src/app/favicon.ico` — App Router favicon convention (not public/)

New assets go under `public/assets/` (or a named subdir like
`public/assets/icons/`) — never loose in `public/`.

## Conventions

- TypeScript strict; `npx tsc --noEmit` must stay clean.
- `npm run lint` (eslint) — zero warnings tolerated.
- Route components colocate page-local helpers; only truly shared
  primitives graduate to `src/components/`.
