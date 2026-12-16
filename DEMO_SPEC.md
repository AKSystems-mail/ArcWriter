# ArcWriter Demo Mode (`/demo`) — Spec

Status: **draft for review** · Dec 2026

## Locked decisions

- `/demo` on the main site. "Try the demo" CTA on the landing page. DEMO banner at the top of every demo screen.
- **Pre-baked fixtures only.** No backend calls, no LLM, no Firestore writes. Nothing a visitor types leaves the browser; reload resets to the seed.
- **Fresh sample project**, a contained dramedy short: **Closing Time**. Poster supplied by Akil.
- **Tour → sandbox.** Seven-step guided tour, then the overlay drops and the same project is fully editable in memory.
- No sign-in. Billing / Upgrade hidden. `Skip tour` available from step 1.
- Tour seen is remembered per browser (localStorage); revisits land in sandbox mode. Banner has `Replay tour` and `Reset demo`.

## 1. Sample film — "Closing Time"

**Format:** short film, 12 pages · **Genre:** dramedy

**Logline:** On the last night before she sells her late mother's diner, a control-freak restaurant consultant finds her regulars — and one very stubborn cook — have locked the door and refuse to let the place close quietly.

**Synopsis:** Marissa Brandt fixes failing restaurants for a living; she hasn't stood inside her mother's diner in nine years. The sale closes Monday, the buyer wants the lot vacant. But Otis the cook, Daisy the waitress, and Walter in the corner booth have other paperwork in mind: a "last service" that turns into one more shift, one more breakfast, and one more chance to decide what this place is actually for.

**Characters**

| Name | Role | Description |
|---|---|---|
| Marissa Brandt (41) | Protagonist | Restaurant turnaround consultant in a pressed blazer. Fixes other people's kitchens; can't sit still in this one. |
| Otis Freeman (68) | Mentor / cook | Thirty-one years at the griddle. Communicates in grunts and perfect pancakes; knows the menu is a love letter. |
| Daisy Quintero (19) | B-story / sidekick | Waitress, two semesters from a hospitality degree, loan application for the diner in her backpack. |
| Walter Boyd (74) | Greek chorus | Retired English teacher in the corner booth. Orders the Blue Plate, rewrites the same sentence in a notebook every night. |

**Beat sheet — Save the Cat, 15 beats** (`beat_sheet_data` keys = snake_case names, per `BeatSheetForm.getBeatValue`)

1. `opening_image` — 11:58pm. Marissa stacks chairs; three regulars won't leave.
2. `theme_stated` — Walter: "Some things don't close. They get handed over."
3. `set_up` — Sale paper in her bag. Buyer wants the lot vacant Monday. The diner is a hole between two consulting gigs.
4. `catalyst` — Otis locks the door from the inside and hands her an apron: the regulars have planned a "last breakfast" that is, technically, a protest.
5. `debate` — She should call the buyer. She makes coffee instead.
6. `break_into_two` — She ties the apron: "One shift."
7. `b_story` — Daisy shows her the loan application for the diner.
8. `fun_and_games` — The last service: consultant runs the floor, regulars run her; broken griddle, smuggled toaster, one table at a time.
9. `midpoint` — The buyer calls; she lies — "still operational." For one shift, the diner works again.
10. `bad_guys_close_in` — The griddle dies mid-service. Otis admits he burned a batch on purpose this morning: first time in 31 years. He's forgetting.
11. `all_is_lost` — Walter's Blue Plate comes out wrong for the first time. He leaves his notebook: it's all about the diner.
12. `dark_night_of_the_soul` — Marissa reads it in the corner booth. Daisy says she wants to buy the place but can't.
13. `break_into_three` — Marissa writes a lease-to-own plan to Daisy on the back of a menu and calls the buyer back.
14. `finale` — The sale is pulled. Otis flips one more pancake; Daisy takes the keys; Walter gets his plate the right way.
15. `final_image` — One month later, 11:58pm. OPEN sign lit. Marissa, in a blazer, waiting tables "just through the weekend."

**Pre-baked coverage** (stored at `projects/{id}.insights`)

- `logic_score`: `84` (a number; the panel labels it "Rationality Score")
- `scene_dynamics`: `{ tension_curve: [...14 numbers 0–10, one per scene: 2,3,2,6,4,3,5,7,8,9,7,4,8,6], milestones: [{ index, label }, ...] }` — object shape, not a bare array (`StoryInsights` reads `dynamics.tension_curve`)
- `macro_audit_result`: `{ structural_integrity_score, plothole_warnings: [...], full_audit_report }` — strengths: Otis's turn, Walter's notebook; weakness: the midpoint lie's stakes
- `hook_scan_result`: `{ velocity_curve: [...], hook_milestones: [...], gatekeeper_verdict: 'READ', pillar_scores: { theme, motivation, tone, catalyst }, detailed_audit }`
- `ai_feedback_messages`: 3–4 short scene notes for the Audit Log
- The same objects are what `demoApi` returns for `/api/critique`, `/api/script/hook_scan`, `/api/script/macro_audit` if a visitor clicks "Initialize Diagnostic" again.

**Pitch copy** — tagline: "One last shift. One stubborn table." · Comps: *The Bear* meets *Steel Magnolias*.

**Pitch shares** (fixtures for `/api/share/list/default/closing-time`): three entries — Atlanta Film Festival (viewed, 14 opens), Palm Springs ShortFest (link sent), Austin Film Festival (not yet opened).

**Poster** — `/demo/closing-time-poster.png`, 2:3 portrait, 1024×1536 PNG, same plate as the project's `poster_url`.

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
- **One deliberate small branch:** `VisualsStudio.handleRegenerate` / `finalizeAsset` return early in demo with the message "Pre-baked in the demo" — the real path uploads base64 to Firebase Storage (`uploadString`/`getDownloadURL`), which would leave the browser. `PitchDeckGallery` also gets a demo read: it is hardcoded to `"ArcWriter - The Genesis"` / `operation_blackout` and calls `/api/user/me`; in demo it takes the title, logline, synopsis, poster and characters from the fixture project instead.

### Fixtures

`frontend/src/demo/fixtures.js` exports the tree:

- `users/demo-user` — displayName "Demo Writer", `subscription_status: 'active'`, `studio_credits: 9999`
- `universes/default/projects/closing-time` — ids chosen to match the app's own fallbacks (`Architect` falls back to universe `default_universe`, `ScriptEditorPage` to `default`) — **and** the shim resolves any `universes/*/projects/*` path or projects query to this one project, so a reload that loses router state still lands on the same data. Fields: owner_id `demo-user`, `universe_id: 'default'`, title "Closing Time", genre `Dramedy`, `format: 'movie'`, `status: 'active'`, `created_at: { seconds: <fixed epoch> }` (Dashboard reads `created_at.seconds`), `poster_url: '/demo/closing-time-poster.png'`, `logline`, `synopsis`, `beat_sheet_data` (15 keys above), `characters` (4, shape `{name, role, description, archetype}`), `source_material`/`bible_content` (the world-bible text with continuity anchors), `insights` (above).
- `.../projects/closing-time/script/content` — `{ blocks: [...] }`, ~110 blocks: opening scene through Final Image in the editor's own element types: `Scene Heading`, `Action`, `Character`, `Dialogue`, `Parenthetical`, `Transition` (strings exactly as `ScriptEditor` emits them).

### Tour

`frontend/src/demo/DemoTour.jsx` — no library. Fixed bottom card (`Step N of 7 · Back · Next · Skip tour`), a spotlight rectangle that dims the rest of the screen around one target element. `tourSteps.js` is the single source of truth:

| # | Route | Target | Copy |
|---|---|---|---|
| 1 | `/demo` | first project card | "Every film starts here. This is Closing Time, a 12-page dramedy — script, beats, cast and pitch already attached." |
| 2 | `/project/closing-time/beat-sheet` (what Dashboard's Blueprint link opens) | beat sheet section | "The Architect maps your story onto the 15 Save the Cat beats. Every field is editable — open any beat." |
| 3 | `/project/closing-time/editor` | editor pane | "The script editor. Formatting is automatic; elements snap as you type." |
| 4 | same page | Story Insights sidebar (open by default, `scene` tab) | "Coverage while you write. The Rationality Score and the Emotional Rhythm curve live here; Structural Audit and Hook Scan are their own tabs." |
| 5 | `/project/closing-time/beat-sheet` (scrolled) | characters section | "Your cast lives with the project, so continuity stays in the room." |
| 6 | `/pitchdeck` for the gallery, then back to beat-sheet → pitch tracker | gallery, then tracker | "Package the pitch — ideas, synopsis, key art — then track every share and who opened it." |
| 7 | `/demo` | no spotlight | "That's the tour. It's all yours: edit anything. Nothing here is saved — hit Reset demo to start clean." |

Behavior: step change calls `navigate(route, { state: { project_id: 'closing-time', universe_id: 'default' } })` (and scroll for same-page targets), waits for the selector (poll, max 2 s), spots it. Last step's button reads **Try it yourself** → hides overlay, sets `aw_demo_tour_done = 1`, lands on `/demo`. If that flag is set on load, tour is skipped. Fonts/colors: existing theme tokens (`arc-teal`, `obsidian-black`).

### Banner

Fixed strip above the app nav on every demo screen: `DEMO — nothing you do here is saved.` plus links `Reset demo` (hard-navigates to `/demo` → reseed) · `Replay tour` · `Exit demo →`.

## 3. Files

New — `frontend/src/demo/`: `demo.js`, `demoFirestore.js`, `demoApi.js`, `fixtures.js`, `tourSteps.js`, `DemoTour.jsx`, `closing-time-script.js` (block list for the fixture); plus `frontend/src/firestore.js` (the facade).

Changed — `frontend/src/firebase.js` (demo `auth` export), `frontend/src/App.jsx` (demo route + ProtectedRoute bypass + skip auth listener + DEMO banner), the 12 files importing `firebase/firestore` (one-line import swap to the facade), `frontend/src/pages/LandingPage.tsx` (`<a href="/demo">` CTA), `frontend/src/components/VisualsStudio.jsx` (demo guard on asset uploads), `frontend/src/components/PitchDeckGallery.tsx` (demo reads the fixture project), `frontend/public/demo/closing-time-poster.png` (Akil).

Untouched — every other page; screens stay identical to production.

## 4. Maintenance checklist

Re-read this list whenever models, services, pages, or Firestore reads change:

1. Any new Firestore read/write must import its functions from `../firestore` (the facade), never straight from `firebase/firestore`, so the shim sees it.
2. Any new `/api/*` call needs a fixture in `demoApi.js` (or it gets `{}` and the screen renders empty).
3. Any new nav link or route needs a branch in `App.jsx` (demo bypass or redirect) and a line in the demo walkthrough check.
4. Shape changes to beats, characters, script blocks, or `insights` → update `fixtures.js` in the same commit.
5. Any new Firebase Storage upload needs a demo guard, or the browser will call the real bucket.
6. Run the demo check before every deploy.

## 5. Open

- Demo visit counter: one anonymous doc per `/demo` load (`stats/demoVisits/…`, same as ScoutBoard's `markVisit`)? Default: yes, one write, no content.
