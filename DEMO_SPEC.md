# ArcWriter Demo Mode (`/demo`) — Spec

Status: **draft for review** · Dec 2026

## Locked decisions

- `/demo` on the main site — canonical URL **https://arcwriter.us/demo** (the `arcwriter.us` domain already serves the same Hosting site; `www.arcwriter.us` 301s to it). **Landing page button:** `TRY THE DEMO` → `<a href="/demo">` (hard navigation, ALL CAPS, slight corner radius, `px-8 py-3`) in the hero next to "Get Started" and in the top nav. DEMO banner at the top of every demo screen.
- **Pre-baked fixtures only.** No backend calls, no LLM, no Firestore writes. Nothing a visitor types leaves the browser; reload resets to the seed.
- **Sample project = living snapshot** of a real ArcWriter project, **The Art of Being Invisible** (Akil's own demo screenplay). Snapshot refreshed weekly; he keeps writing in the real project.
- **Tour → sandbox.** Seven-step guided tour, then the overlay drops and the same project is fully editable in memory.
- No sign-in. Billing / Upgrade hidden. `Skip tour` available from step 1.
- Tour seen is remembered per browser (localStorage); revisits land in sandbox mode. Banner has `Replay tour` and `Reset demo`.

## 1. Sample project — "The Art of Being Invisible" (living snapshot)

The demo shows a **snapshot of a real, active project** working in Akil's account (`universes/universe_395edc76/projects/project_1dba5371`). He keeps writing in the real project as usual; the demo is a one-way copy refreshed weekly. A visitor in a month sees more of the screenplay than a visitor today, and their edits never leave the browser.

**Current state** (Dec 30): 3 pages · 2 scenes · 29 blocks · 6 characters · genre "Biographical Crime Thriller with Heist & Comedy Elements" · vibe `noir`.

**Heartbeat** — `.github/workflows/demo-snapshot.yml`, `cron: '0 7 * * 1'` (weekly, Mondays 07:00 UTC) + `workflow_dispatch`:

- `scripts/demo_snapshot.py` (stdlib only, Firebase service-account secret — same one Error Watch uses) reads through Firestore REST:
  - the whole project doc: `title`, `logline`, `synopsis`, `genre`, `vibe`, `mode`, `persona`, `registration`, `bible_content`, `source_material`, `beat_sheet`, `beat_sheet_data`, `characters`, `poster_url`, `teaser_url`, `created_at`, `insights`
  - `script/content` (`blocks`) and `script/snapshots/*` (version history cards)
  - every `share_links` doc with `project_id == project_1dba5371`, with its `events` subcollection → pitch tracker + open analytics
- writes `frontend/src/demo/snapshot.json` `{ snapshot_at, project, blocks, snapshots, shares }`, **commits only if it changed**; the push triggers the normal `ci.yml` deploy.
- Left out on purpose: credit / billing data (the demo user is a fixture: `subscription_status: 'active'`, high credits), the owner's account doc, and every other project.
- Pitch tracker, share links and analytics **are** included (they are demo content), matching the shot the dashboard's pitch screen renders.

**Assets** — `posters/`, `character_anchors/`, `teasers/` are already public-read in `storage.rules`, so the snapshot keeps the doc's URLs; nothing is committed.

**Pages in the copy are computed, not written** — the tour reads the title and `paginate(blocks).length` from the snapshot, so "a 3-page biopic thriller" becomes "a 10-page…" with no copy edit.

**AI buttons — active, answering from the snapshot.** Every analysis button stays clickable; `demoApi` answers `/api/critique`, `/api/script/hook_scan`, `/api/script/macro_audit`, `/api/script/generate_starter` from the snapshot's saved `insights` (`logic_score`, `scene_dynamics`, `ai_feedback_messages`, plus `macro_audit_result` / `hook_scan_result` when the project doc has them) after a ~1.2 s delay, so it reads as a run. Nothing is generated; if the live project has not run a given analysis, the panel stays empty exactly as it does in the real app — run it once in ArcWriter and the next heartbeat carries it.

## 2. How it works

### Demo flag

`frontend/src/demo/demo.js`:

- `IS_DEMO` is resolved **once at module load** (the shim is chosen at import time, not per render): URL path starts with `/demo` **or** `sessionStorage.aw_demo === '1'`.
- Landing on `/demo` sets the sessionStorage flag. The flag makes in-app navigation to `/dashboard`, `/architect`, `/project/:id/editor`, `/pitchdeck` stay in demo mode and survive a reload (URL-path-only checks would drop out the moment React Router changes the URL).
- Demo entry and exit are **hard navigations** (`<a href="/demo">`, `location.assign('/')`), never `navigate()` — a module-load-time decision can't flip inside an already-running SPA. `Exit demo` clears the flag; signing in clears it too.
- `/demo` renders `Dashboard` directly, outside `ProtectedRoute`.

### One shim, no page branches

Pages import Firestore *functions* directly (`import { doc, onSnapshot } from 'firebase/firestore'` — 12 files), and the SDK's `doc()` rejects a non-`Firestore` first argument. Swapping only the `db` export therefore does **not** work. The shim is a facade module:

- New `frontend/src/firestore.js`: re-exports the real `firebase/firestore` when not demo, the in-memory shim's functions when `IS_DEMO`. The 12 files change `from 'firebase/firestore'` → `from '../firestore'` (mechanical). Same idea for `firebase/storage` only if needed — no: VisualsStudio's upload path is short-circuited (below).
- `demoFirestore` = in-memory object graph implementing only the surface the app uses: `doc`, `collection`, `collectionGroup`, `query`, `where`, `orderBy`, `limit`, `onSnapshot` (fires immediately + on local mutation), `getDoc`/`getDocs`, `setDoc`, `updateDoc`, `deleteDoc`. `collectionGroup('projects')` runs off the fixture tree like a real query (`where('owner_id','==', uid)`), so Dashboard and TrafficController behave unchanged.
- `auth` in `firebase.js` = `demoAuth`: `currentUser` always set (`{ uid: 'demo-user', displayName: 'Demo Writer', getIdToken: async () => '' }`), `signOut()` no-op, `onIdTokenChanged(cb)` calls `cb(currentUser)` and returns an unsubscribe (PitchDeckGallery calls it). `App.jsx` skips `onAuthStateChanged` when demo.
- `window.fetch` wrapper for same-origin `/api/*` → `demoApi` route table returning fixture JSON. Must answer at least: `/api/critique`, `/api/script/generate_starter`, `/api/script/hook_scan`, `/api/script/macro_audit`, `/api/script/list_snapshots/*`, `/api/script/save_snapshot`, `/api/bible/update`, `/api/project/character/update_anchor`, `/api/assets/generate`, `/api/assets/regenerate`, `/api/user/me`, `/api/share/list/*`. Unknown `/api/*` → `200 {}`. **Nothing reaches Cloud Run.**
- Billing route → redirect `/demo`; `Upgrade Plan` and `Admin Console` buttons hidden; `PricingModal` never opens because the demo user is `subscription_status: 'active'` with high `studio_credits`.
- **Asset generation is off in demo.** `VisualsStudio` already has an `isSubscribed` gate in production; in demo every generation button (poster, character anchor, teaser, `finalizeAsset`) is `disabled`, label unchanged, with one inline note beside them: `Available only for active accounts`. No `/api/assets/*` call is made and the upload path (`uploadString`) can never run. Existing poster / character anchors / teaser still render from the snapshot's URLs. `PitchDeckGallery` also gets a demo read: it is hardcoded to `"ArcWriter - The Genesis"` / `operation_blackout` and calls `/api/user/me`; in demo it takes the title, logline, synopsis, poster and characters from the snapshot project instead. `download PDF` / pitch-deck export hidden (auth-gated endpoints).

### Fixtures

`frontend/src/demo/fixtures.js` builds the tree from `frontend/src/demo/snapshot.json` (the generated file above; never hand-edited):

- `users/demo-user` — displayName "Demo Writer", `subscription_status: 'active'`, `studio_credits: 9999` (hardcoded; billing stays out of the snapshot)
- `universes/universe_395edc76/projects/project_1dba5371` — the snapshot's `project` fields, with `owner_id` rewritten to `demo-user` and `status: 'active'`; `created_at` kept as `{seconds}`. **The shim resolves any `universes/*/projects/*` path or projects query to this one project**, so a reload that loses router state, or the app's `default` / `default_universe` fallbacks, still land on the same data.
- `.../project_1dba5371/script/content` — `{ blocks: snapshot.blocks }` (element types exactly as `ScriptEditor` emits them)
- `.../project_1dba5371/script/snapshots/*` — `snapshot.snapshots`
- root `share_links/*` — `snapshot.shares` (docs + their `events` subcollection), so the pitch tracker and open analytics render as they do for the real account

### Tour

`frontend/src/demo/DemoTour.jsx` — no library. Fixed bottom card (`title · N / 8 · Skip · Next`, last step `Finish`); auto-shifts to the free side of the screen so it never covers the spotlight target, a spotlight rectangle that dims the rest of the screen around one target element. `tourSteps.js` is the single source of truth (`route`, `target` selector, `title`, `body`):

| # | Route | Target | Copy |
|---|---|---|---|
| 1 | `/demo` | first project card | "Every film starts here. This is *{title}*, a {pages}-page {genre} — script, beats, cast and pitch already attached." |
| 2 | `/project/project_1dba5371/beat-sheet` (what Dashboard's Blueprint link opens) | beat sheet section | "The Architect maps your story onto the 15 Save the Cat beats. Every field is editable — open any beat." |
| 3 | `/project/project_1dba5371/editor` | editor pane | "The script editor. Formatting is automatic; elements snap as you type." |
| 4 | same page | Story Insights sidebar (open by default, `scene` tab) | "Coverage while you write. The Rationality Score and the Emotional Rhythm curve live here; Structural Audit and Hook Scan are their own tabs." |
| 5 | `/project/project_1dba5371/beat-sheet` (scrolled) | characters section | "Your cast lives with the project, so continuity stays in the room." |
| 6 | `/pitchdeck` | pitch gallery | "Pitch deck: poster, tagline and pitch materials, ready to present." |
| 7 | `/project/project_1dba5371/beat-sheet` (scrolled) | pitch tracker | "Share links and analytics: send a pitch link to a reader and see who opened it and how far they read." |
| 8 | `/demo` | no spotlight | "Try it yourself: edit anything. Nothing here is saved — this copy resets every time you reload." (`Start your own` + `Finish`) |

Behavior: step change calls `navigate(route, { state: { project_id: 'project_1dba5371', universe_id: 'universe_395edc76' } })` (and scroll for same-page targets), waits for the selector (poll, max 2 s), spots it. Last step's button reads **Try it yourself** → hides overlay, sets `aw_demo_tour_done = 1`, lands on `/demo`. If that flag is set on load, tour is skipped. Fonts/colors: existing theme tokens (`arc-teal`, `obsidian-black`).

### Banner

Fixed strip above the app nav on every demo screen (`aw-demo-banner`, app content shifted down 28px): `DEMO · {title} · snapshot updated {snapshot_at: date} · edits are not saved` + `Replay tour` · `Reset demo` (hard-navigates to `/demo` → reseed) · `Exit demo` → landing. `download PDF` / pitch-deck export stays hidden in demo (the export endpoints are auth-gated).

## 3. Files

New — `frontend/src/demo/`: `demo.js`, `demoFirestore.js`, `demoApi.js`, `fixtures.js`, `snapshot.json` (generated, committed), `tourSteps.js`, `DemoTour.jsx`; `frontend/src/firestore.js` (the facade); `scripts/demo_snapshot.py` + `.github/workflows/demo-snapshot.yml` (the daily heartbeat).

Changed — `frontend/src/firebase.js` (demo `auth` export), `frontend/src/App.jsx` (demo route + ProtectedRoute bypass + skip auth listener + DEMO banner), the 12 files importing `firebase/firestore` (one-line import swap to the facade), `frontend/src/pages/LandingPage.tsx` (`<a href="/demo">` CTA), `frontend/src/components/VisualsStudio.jsx` (demo guard on asset uploads), `frontend/src/components/PitchDeckGallery.tsx` (demo reads the snapshot project), export/download buttons hidden in demo.

Untouched — every other page; screens stay identical to production.

## 4. Maintenance checklist

Re-read this list whenever models, services, pages, or Firestore reads change:

1. Any new Firestore read/write must import its functions from `../firestore` (the facade), never straight from `firebase/firestore`, so the shim sees it.
2. Any new `/api/*` call needs a fixture in `demoApi.js` (or it gets `{}` and the screen renders empty).
3. Any new nav link or route needs a branch in `App.jsx` (demo bypass or redirect) and a line in the demo walkthrough check.
4. Shape changes to beats, characters, script blocks, or `insights` are picked up by the next heartbeat — never hand-edit `snapshot.json` or `fixtures.js` for content.
5. Any new Firebase Storage upload needs a demo guard, or the browser will call the real bucket.
6. Run the demo check before every deploy; if the heartbeat commit caused a demo break, `git revert` that commit.

## 5. Open

- Demo visit counter: one anonymous doc per `/demo` load (`stats/demoVisits/…`, same as ScoutBoard's `markVisit`)? Default: yes, one write, no content.
- Today the project has `logic_score` (85), `scene_dynamics`, `ai_feedback_messages` but no `macro_audit_result` / `hook_scan_result` — those two tabs show empty in the demo until the analysis is run once in ArcWriter (then the next snapshot carries it). No fake data.
