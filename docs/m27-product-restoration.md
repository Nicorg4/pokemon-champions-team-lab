# M27 — product restoration acceptance contract

The working original HTML is the product-quality floor. The latest
provided screenshot shows Battle / Log / Stats / Settings / Damage,
the three-step Battle flow, a team-card strip, compact 3×2 roster,
type badges, Mega labels, item/ability/nature/SP/moves, Edit and
Continue. The M26 user screenshot showed a failed native boot
(initNativeBuilder is not defined) and legacy administrative forms.

## Scope of the current slice

- M27.1: defer initialization until DOMContentLoaded, hide irrelevant
  legacy controls even on failure, fail closed on missing modules or
  rejected catalog, actual readiness flags and slow-module regression.
- M27.2–5: trial-only presentation of the existing native modules,
  separate Battle/Log/Stats/Settings/Damage views, three distinct
  Battle steps, compact roster and modal editor, source-scoped team
  cards, typed opponent grid, Bring cards, responsive CSS and real
  browser navigation/replay tests. The current draft is not a saved
  revision unless explicitly saved. Previous records remain separate.
  Recent legacy results are reverse storage order, not certified
  chronology. Unknown outcomes excluded from win-rate denominator.
  Native Stats is a recent-session phase summary (up to 50), not
  a restored full legacy analytics dashboard. No active Learning.
- No tactical scoring change, schema migration or private data commit.
  Ordinary non-trial views retain their existing control paths.

## Explicit limits

The actual latest working HTML is not present in the repository or
accessible project/library files. This slice is based on the provided
screenshot and existing native code, not copied original CSS. Do not
call it exact visual or functional parity. Sprites, archive/reorder,
original edit workflow details, full Stats/Log/Settings/Damage parity
and complete battle timeline are outstanding. No external sprite
requests were added; resolve provenance from the actual HTML first.
The current Engine 52 backup is also unavailable; Engine 51/48 are older.
Do not infer the current Aegis builds from older backups.

## Next source-grounded gate

Obtain the exact current HTML and backup; hash and run locally, inspect
CSS, markup, handlers, persistence, and actual workflows. Inventory
route-by-route, reproduce reference states and compare equivalent
viewport screenshots. Keep all original functionality and interaction
quality as acceptance criteria, not just test counts. Do not publish
private HTML, personal data or unreviewed third-party assets.

Verify actual Chromium boot/readiness, real import with metadata
preserved, zero unexpected runtime errors, Analyze, Live, navigation,
feedback/recovery/export, historical semantic and cold-start suite.
Retain the working HTML until the restored candidate is validated
on the user's installation. Main untouched.

## M28 usability slice

Transactional slot edit (Save changes/Cancel/Escape); canceled edits leave battle snapshot intact. Searchable opponent identity picker; blur cannot masquerade as selected identity. Action-first T1 cards; click two actual rival identities after recording the preview, with manual selection retained. Technical and evidence disclosures, with negative holdout and alternate accuracy warnings kept visible. Native log paginates all stored sessions with explicit filters and verifies visible rows' chains. Aggregate labels are descriptive and do not certify all hashes or learning eligibility. Legacy log and statistics remain independent, with separate filters and W/L denominators. Actual catalog source controls capture browser screens using authored teams and sample history, never personal data. No policy or schema changes. Exact HTML, sprites, current private backup and historical semantic parity still missing.

## M28.6 — navigation state and legacy paging

Global legacy actions restore prior button disabled states instead of enabling every button; authoritative native and Trial step gates are resynchronized. Legacy paging now supports both directions with visible ranges, filter reset to page one, and a request serial guarding against stale history responses. Added Chromium regression with 26 authored legacy records, a single-result filter, record detail and an unavailable Recommendation step. No scoring, catalog or persistence changes. Browser/CI results must be recorded separately; this change is not a stability certification.

## Source reference update (2026-12-11)

Exact I5b was supplied in chat and matched the registered fingerprint; the prior statement that it was unavailable refers to earlier work. Its bytes are still not in this public repository. [Source-inspected UI contract](legacy-ui-reference.md) is now available across chats. The backup, GK-01, visual captures and historical parity remain outstanding. Do not assume that a future chat can read the original bytes solely because it can read these docs.

## M29.1 — source-informed roster and battle briefing

M28.6 passed public unit, pinned catalog, and package workflows. This presentation-only increment uses the verified I5b UI inventory: compact sticky header on desktop, selected-team label and historical metrics, a 3×2 roster at desktop with local identity rail, type-accented moves, explicit team footer, more compact modal and original Bring 4 ordered Lead then Back. The existing conditional preview T1 is open by default and clearly labeled hypothetical. No new recommendations, probability or evidence are generated; existing ranking, snapshot and reveal gates remain unchanged. Actual sprites are deliberately deferred pending asset provenance; the identity rail displays catalog number/types only. Added Chromium acceptance checks at 1440, 1366 and 390px, 24 moves, no document overflow, original Lead/Back grouping and conditional plan visibility. CI and screenshot review of this increment pending; private backup and legacy semantic parity remain unverified.

## M29.2–4 — transactional draft and evidence-aware battle UX

M29.1 initially failed real browser boot because a detached recommendation heading was looked up through the document. Fixed in c48af68, then expanded the original three-step workflow: unsaved draft guard on replace, editor search using existing catalog selects, preview completeness and possible-control readout (catalog possibility is not likelihood; supplied draft is not a revealed fact), top-three selectable live quartets, explicit current live selection and original conditional T1 kept unchanged. No alternative T1 is invented for rankings without reads. Added browser assertions for these paths. Source art remains deferred; no external requests. Validation pending for new commit.

## M29.5 — descriptive native analytics

The filtered native journal report now optionally aggregates all matching sessions, not just the visible page: team by recorded name, available/selected/lead own Pokémon, recorded own lead pairs, opponent preview encounters and revealed lead counts, plus last 30 results. Selection is read from recorded reveal, never inferred from top recommendation; no execution guarantee, W/L only known feedback, independent from ranking or Learning. Responses are bounded to 50 rows per group. Existing logs and schema unchanged. Added unit controls with different recommended vs registered selections, filter and pending cases, and browser stats checks after restart/feedback. The two detached DOM lookups from M29.1 were fixed separately. New full CI and screenshot review remain required.

## M29.6 — optional authorized local sprite integration

No external asset downloads or third-party images are committed. Trial can load user-provided PNGs from `private/sprites/<exact-catalog-id>.png`; unknown IDs, symlinks, oversized files and invalid PNG headers are rejected. The manifest and image route are local only, with same-origin resource policy. Roster, opponent, Bring and reveal cards use the same ID mapping and fall back to the catalog number when a sprite is absent or fails to decode. Public tests use a synthetic one-pixel PNG, not copyrighted art. The preceding fbd7e64 commit passed the two public unit workflows and the source package workflow; the new analytics/sprite increments need their own complete gates. No claim of original screenshot parity.

## M29.7 — serialized draft operations and regression hardening

Draft import/clone/save/load now share an exclusive UI operation guard. While the operation is pending, team source cards, editor, relevant draft controls, navigation and Analyze are disabled. Captured source keys cannot be overwritten by a later selection; reversion to the exact clean draft restores its selected card. Failed refresh after a successful save is reported separately from failed persistence. Added a browser control that holds and releases a real clone API call, verifies locking, and dismisses a dirty replacement confirmation before restoring the clean draft. No engine scoring or journal schema change. Prior M29.5 verified 214 JS and 116 Python tests, full browser trial (zero page errors), and real source package (Analyze 11.046 s, Live 0.933 s, 228806 preview branches). This is not an Aegis or private historical gate. Final M29.7 CI pending.

The M29.6 browser/unit gates passed, but the clean package recorded two console 404 errors after same-origin images were enabled. The likely cause is implicit favicon fetching on both page loads. Added a local original geometric SVG favicon, explicit empty fallback for `/favicon.ico`, and console-location diagnostics; do not waive errors. The package must be rerun to confirm the hypothesis.

## M29.8 — historical analytics and real-catalog viewport acceptance

I5b saveLog/renderStatistics were inspected directly: p1/p2 = own lead, p3/p4 = back; rivals = stored observations, previewRivals = preview, rivalLead = stored pair (possibly derived by legacy migration). Added filtered, descriptive read-only legacy analytics using those fields without recomputing or rewriting source rows. Expose counts of incomplete records, ranked/calibration/unknown (no assumed ranked status), known W/L denominators, teams by exact key, Bring/Lead/Back/MVP, recorded opponent observations, rank/archetype labels and storage-order recent results. No inferred opposing lead from preview; no current build attribution. Unit tests cover partial logs, duplicate opponents, explicit lead vs recommended lead, filtering and immutability. Source package browser now checks historical breakdown and captures real-catalog 1366 and 390px layouts in addition to 1600px. Exact historical backup and manual screenshot parity still not verified.

### M29.9 · viewport pass
Actual M29.8 source screenshots were retrieved and inspected: the 1366-wide roster full-page capture was 1396 px high, with Continue below the fold; opponent analysis was also buried. Compact desktop spacing, visible workflow actions, optional rival draft disclosure and no fixed-height clipping address this. The source suite now verifies the six-card roster / Continue and six opponents / Analyze fit within 1366×768 and 1600×900, plus mobile width checks. M29.8 verified 214 JS and 118 Python tests, zero page/console/HTTP errors, fresh source package, replay, restart, Analyze 13.073 s and Live 1.950 s (228806 preview branches). These are public-fixture measurements, not actual Aegis certification.

### M29.9 verification checkpoint (2026-12-11)
Code commit `5e76a628ac53fd8bb4f39df2684580e01ab10811`. Both public unit/browser workflows and source-only package workflow passed. Source package job 149777198420 / run 48724068133: actual pinned catalog, 228806 branches, preview 7.997 s, Live 0.902 s, zero page/console/HTTP errors, replay and real restart PASS, source bytes preserved. Timings are single-fixture observations; previous M29.8 was 13.073 s / 1.950 s, not a performance improvement claim. Source package SHA256 `cddc003bca69f544e898d9d2816d29974c6cf6764e8c160655a5589e188ef0c0`. Actual 1366×768 captures manually inspected: six roster cards and Continue visible; six rival cards, Analyze and capability readout visible. Mobile horizontal overflow gate PASS. Private older Engine 51 / Schema 36 backup was read locally: 332 records, 5 structurally converted teams, original bytes unchanged. No private data committed. Actual latest Engine 52 Aegis, private historical replay, exact original visual parity, official legality and full cold-start suite remain unverified. Local PNG assets not bundled. Minor follow-up: successful pasted-preview status ends with a period, so the optional disclosure auto-close condition needs matching. Next: M30 lifecycle and then M31 tactical regression / generalist validation. No ranking changes and no merge to main.

### M29.10 · I5b automatic sprites
The exact Engine 52 HTML uses direct `play.pokemonshowdown.com/sprites/gen5/<slug>.png` requests, fixed GameWith/PokeAPI exceptions, aliases for forms and fallback attempts. Trial now uses that pattern by default, after checking its optional private local PNGs. Resolver derives slugs from projected catalog identity/form (not arbitrary display input); fixed exceptions are presentation-only. Unlike I5b, a missing distinct form never silently becomes its base form. Roster shows configured Mega art; original Bring and alternative cards show initial Mega only when selected. Online toggle in Settings is persisted locally; no referrer is sent, external image hosts only receive the normal request metadata and image identifier. No remote script/connect privileges and no asset bundling. Shiny metadata is not part of the native draft schema and is not added in this increment. The earlier source package no-CDN test remains deterministic; Chromium remote path is separately tested with routed synthetic PNG, not an assertion of live CDN uptime. Fixed successful pasted-preview disclosure close. No scoring, data migration, journal or Learning changes. CI pending.
