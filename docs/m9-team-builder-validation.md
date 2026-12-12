# M9 — Team Builder, genuinely authored cold start and reconstruction matrix

## Sources and scope

Existing I5b and GK-01 trusted reference SHA-256 values and the current 336-log / five-team backup hash were checked again and match the baseline. Engine 52 / Schema 36 unchanged. The attached handoff mentions an older backup; use the actual attached backup. Prior M8 CI #250 passed on 163ba9d. No engine score, tactical strategy, cache implementation, active learning or compatibility bundle change in M9.

## Builder

The local application now supports new teams and copies of build configurations. scripts/team_builder.py validates exact request shape, six members, four named moves, integer points 0..32 with a maximum of 66 allocated per build, and a paired Mega form/ability. The trusted catalog query worker runs with empty state, no roster or opponent/execution history. It resolves canonical identities, item, nature, ability, local Mega form/stone compatibility, existing vBuildAudit, computed stats and move coverage. Duplicate canonical identities, duplicate nonempty items, duplicate moves and unknown core data block saving. Underallocated points and missing item can warn. A learnset mismatch or absent learnset may warn rather than block; this is not a legal-team checker.

Newly authored members are hydrated from recognized move data, with mechanically derived tags and no inherited manual synergy, turns or ruleProfile. The local catalog has 1,254 recognized non-Mega names, 232 with exact stats and known abilities, and 575 move names. These numbers are NOT M-D eligibility counts. National Dex Species Clause across alternate/regional forms is not yet enforced (canonical form IDs are distinct, e.g. Rotom Wash vs Heat). Mega item mapping inherits the local catalog/inference limits. Current availability, abilities, learnsets and ability/move effects must be verified independently.

New revisions are saved under a private directory, mode 0700, with unique UUID keys, content digest and reference SHA. Files are mode 0600 and atomically linked without overwriting an existing revision. Reload verifies digest, file identity and matching reference. Different reference drafts are not activated. No input backup rewriting. Not encrypted, signed or certified durable under every power-loss scenario.

app/builder.js provides a six-slot editor, empty/clone actions, stat budget, local catalog suggestions and per-species options, audit warnings, computed base/Mega stats and save/select revision. scripts/local_app.py serves the new routes under the existing loopback Host/token/Origin guards, rejects saving during an active session, and handles SIGINT/SIGTERM for shutdown. The optional --drafts path defaults to a private sibling team-drafts directory.

## Verification

- Four additional Python unit tests; 40 Python tests passed locally. Existing 64 Node unit tests retained. Both app JS files pass node --check; all Python sources compile.
- scripts/check_team_builder.py on both reference bundles: six Aegis builds reconstructed, ready, one local coverage warning per reference; nine negative cases each (duplicate identity, item, unknown item/ability/nature/move, duplicate move, wrong Mega and no stone). 18 rejections.
- scripts/check_builder_stats.py: 1,262,250 comparisons per reference across base stats 1..255, 33 possible SP values, 25 local natures and six stats; zero arithmetic differences against the equivalent level-50 Champions reference expression. This does not independently certify local nature mappings or individual species data.
- scripts/check_builder_ui.py: actual UI in offline Chromium with synthetic API replies, six editable slots, clone, invalid stat budget blocked, audit, new revision selected, mobile 390px no horizontal overflow, zero page errors. Browser-server E2E remains NOT VERIFIED due the environment's localhost restriction.
- scripts/check_builder_app.py: actual HTTP API starts from an empty schema-36 input, saves a fresh draft, rejects invalid budget and duplicate item saves, refuses save while active, runs cached Analyze (3.855 s) and Live T1, and recovers revision and decision after server restart. All 15 rows match the control except intentional new teamKey, and that key is asserted; complete effective config, metadata and live equal. The empty source input bytes remain unchanged. Initial comparator incorrectly demanded the old teamKey; corrected to assert the revision key and compare every other field. Initial shutdown also timed out because SIGINT was inherited ignored in the background test; explicit signal handlers and SIGTERM shutdown fixed it. Final smoke exited 0.

All eleven added/updated source, UI and test/diagnostic blobs checked against actually tested local files. Raw fixtures and journals are private.

## Authored rain team, zero backup history

This is a newly authored six-build team rather than mixing existing build records. Created from an empty input, saved and reloaded from draft storage, 66 SP each, six distinct species and items, 24 moves present in local learnsets. No Mega candidate or manual team rule/turn/synergy. Local audit ready with two coverage warnings: Last Respects conditional damage and Will-O-Wisp status tactical effect. Six species, 36 base stats, six selected abilities and 24 move entries also cross-checked against the pinned M-D Showdown source, no discrepancies in these fields. Full official current legality and complete mechanic support remain unverified. See [M-D source baseline](m9-md-source-baseline.md).

Two distinct six-rival previews with explicit reveals tested on GK-01, each using normal M6 uncached control, combined audit and combined cached FastDecisionSession in private validation journal. All six invocations completed, full effective input, metadata, all 15 recommendations, Live T1 and forward/risk/joint counts match the respective control. 60 paired saved rows (four audit/cached comparisons vs two uncached controls). Audit re-computed all 43,572,311 normalization and 9,078 tactical memo hits with zero mismatch. Counts are call checks, not independent battles.

| Preview | Normal s | Combined audit s | Combined cached s |
| --- | ---: | ---: | ---: |
| Sun / Trick Room | 18.489 | 23.529 | 3.581 |
| Balance | 20.590 | 25.253 | 3.120 |

Eight distinct M7–M9 normal/audit/cached scenarios have now shown under-8-second cached Analyze. These are single observations, not controlled repeated timings or a universal bound. New M9 historical reconstruction matrix below also contains slower cases. Fast mode stays experimental opt-in.

## Historical reconstruction matrix

scripts/check_reconstructed_matrix.py runs explicit handoff IDs supplied locally, reconstructing with CURRENT own builds, no execution history or opponent intel and only stored six names and a matching explicit lead. No other historical field is used. It does not restore the exact historical builds/evidence or certify replay of the original decision. Uses audit vs cached (not a fresh normal control per historical case); complete effective input, metadata, preview, live and core mechanics counts compared. Records verified. Validation-only journal per mode/fixture.

15 handoff cases attempted: 11 structural parity, four NOT_VERIFIED because stored revealed identities do not match preview identities directly (Mega representation issue), zero execution/parity failures. Script exits 1 intentionally on any omitted or failed case. No timeouts among completed cases. 165 paired saved rows, 457,704,274 audited name hits and 104,085 audited tactical hits, all exact. Audit elapsed 32.665–68.077 s, cached 4.339–8.832 s; nine of 11 cached below 8 s. Counts not independent battles. Do not classify skipped cases or structural parity as passing historical tactical invariants.

Qualitative observations using current builds:
- Multi-TR: Incineroar/Kleavor with Throat Chop into Armarouge and X-Scissor into Indeedee recovered.
- Snow: switch Sceptile to Toxtricity and Fake Out Ninetales recovered.
- Psyspam/TR: direct pressure rather than Detect in tested reconstruction.
- Fake Out waste: still double-targeted Swampert with Energy Ball/Fake Out; investigate conditional necessity, not verified denial success.
- Screen setter: Fake Out into Grimmsnarl; cannot conclude post-action screen valuation is correct from the selected line alone.
- Feint positive control: not recovered in this current-build reconstruction.
- Focus-fire positive control: current line splits targets, no historical tactical pass claimed.
- Garchomp/Ditto: previous open difference persists (Rillaboom/Primarina, both targeting Garchomp).
- Indeedee/Armarouge and Indeedee/Sneasler: different current leads; need original builds and explicit slot-erasure/terrain evidence to evaluate the historical invariants.
- Sludge Bomb into Gogoat / Fake Out into Cinderace historical expected line not recovered with current builds. This is a diagnostic difference, not proof of a newly introduced engine regression.
- The four strict identity skips and two other scenario descriptions without IDs in handoff are not certified.

## Run locally

Linux, Python 3 and Node 22, trusted private bundle and input; do not publish raw snapshots.

    python scripts/local_app.py private/engine.json private/backup.json private/sessions.sqlite3 --port 8765
    python scripts/check_team_builder.py private/engine.json private/backup.json --team TEAM_KEY
    python scripts/check_builder_stats.py private/engine.json
    python scripts/check_builder_ui.py
    python scripts/check_builder_app.py private/engine.json private/control.json private/new-builder-test
    python scripts/check_reconstructed_matrix.py private/engine.json private/backup.json private/new-regression-journals --prefixes ID_PREFIX1 ID_PREFIX2
    python -m unittest discover -s tests -p 'test_*.py'
    node --test tests/*.test.mjs

The real API smoke needs a verified authored-team control with reveal. UI smoke requires Chromium and Playwright. Historical fixture prefixes must uniquely identify private logs and never be published. No original full backup migration/Chromium legacy boot re-verification in this milestone; prior raw-vs-normalized adherence issue remains.

## Remaining gate

Current game knowledge is the critical next blocker: upstream secondary sources identified and pinned, but no new M-D data activated. Need source-backed form/national species IDs, legality and exact Mega/item relationships, learnset and mechanics refresh, and test versioned data against both current and historical fixtures. Preserve legacy baseline and decision snapshots. Then address the historical semantic differences and four strict Mega identity skips without adding hindsight. Learning remains shadow only; no production release. Original inputs, main and historical records untouched.
