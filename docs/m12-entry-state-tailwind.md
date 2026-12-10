# M12 — Resolved entry state, Tailwind forward candidate and historical slot reconstruction

## Scope and sources

The exact I5b and GK-01 HTMLs and current 336-log, five-team backup were reopened; all three SHA-256 digests match baseline at final check. The attached backup supersedes older handoff references. Prior CI #302 passed on 79fc59b. Engine 52 / Schema 36 remain the production reference. The M10 projection package and M11 damage candidate are unchanged.

Sources inspected: pinned smogon/pokemon-showdown@dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24 (abilities and conditions); official December 2 balance and M-D announcements; Bulbapedia Commander and Order Up mechanics and December 2026 Smogon Champions mechanics test thread. The Champions-specific targeting and cancellation rules are important: ordinary opposing single-target attacks aimed at the swallowed slot redirect to host, and the swallowed actor no longer counts for ordinary all-foe spread damage. Do not confuse one spread target with singles screen modifiers. Host remains commanded/trapped after passenger faints, Order Up form bonus then stops; passenger becomes targetable when host faints but its cancelled action does not resume that turn.

## M12.1: resolved state component

src/engine/entry-state.mjs is a pure detached resolved-event board model. The caller provides explicit identity, form, active ability, occupancy slot, event order, and resolved defenses/hit state. It implements bounded seven-stat stages, Commander eligibility/boost/action cancellation/switch lock/target routing, Special Order activation and Mega ability change, Costar stage-vector copy, Download resolved defense comparison (tie SpA), Slow Start five-turn timer and modifier ports, and Order Up post-hit form boost. Uses National Dex IDs 978/977 only for the explicit species-restricted game mechanic, not for recommendation or team scoring. No inferred opponent ability from learnset. No input mutation.

Limitations: no autonomous event-order resolution, suppression, boost-prevention interactions, residual/forced-switch engine, Costar critical volatiles, generic move engine, or all target classes. Slow Start factors are returned but not applied to the production damage/speed consumers. This is NOT an integrated ranking fix. M11 unsupported own ability guards remain. Full source-specific edge cases need further verification.

13 Node unit tests cover activation/reentry, stage bounds, duplicate occupancy, cancellation/release, replacement, target topology, timer, copy, explicit Download defenses, Order Up form/miss/faint, invalid inputs. Actual scripts/check_entry_state.py connects the pure component to the M11 real damage formula using seven catalog fixture contexts: Wave Crash 46–55 -> 93–110; incoming Rock Slide 42–51 -> 30–36 with doubled defense and one spread target; Mega Tatsugiri special attack 187 -> 280 -> 124 after a two-stage drop; copies and Download checked. These are explicit synthetic matchup/build calculations, not universal benchmarks. The first VM attempt lacked structuredClone; replaced with detached explicit copying. Corrected same-turn cancellation after source review before the final passing tests.

## M12.2: real Tailwind integration candidate

scripts/md_tailwind_candidate.py binds existing M4.3 tailwind-projection.mjs to the generated forward module in an independent M11-derived validation/replay session. Removes the undefined opponentControlProfile port, supplies rr23ModeProfile, patches the field projection and both response branch sites. Retains existing .35 threat threshold, .62 field coefficient, .68 response coefficient and M4.3 confidence scaling; no new fitted weights. Uses existing observed/prior confidence, not legal-only evidence. Per-setter denial and active TW/TR preserved. Revision md-tailwind-projection-v1 and transformed source hashes recorded. No changes to prior M10/M11 snapshots or normal/default app. Not integrated into the M-D web app yet.

Actual generated-port diagnostic: revealed confidence 1 old projection 0 and zero response branches, new .62 and one branch; full denial zero/zero; prior .58 projects .3596 with a response branch; legal-only .08 zero/zero; no signal zero/zero; active TW 1 with no redundant setup; active TR preserved alongside projected TW .62. These are heuristic projection coefficients, not real-world probabilities. Seven directed checks passed.

Four complete paired audit/cached analyses:

| Fixture | Audit s | Cached s | Score changes vs M11 | Max score delta |
| --- | ---: | ---: | ---: | ---: |
| Aegis (Tailwind prior) | 50.989 | 6.572 | 3 | .216838 |
| M11 authored team / M-D (legal-only signals) | 32.838 | 4.268 | 0 | 0 |
| Same team / TR-sun (no signal) | 34.740 | 5.278 | 0 | 0 |
| Authored team / explicit setter lead | 30.851 | 3.987 | 3 | .334428 |

All 60 full recommendation rows, Live T1 and generated core counts match within each audit/cached pair. Two no-eligible-setter controls preserve all 30 rows and live outputs versus M11. Both eligible cases changed shared audit fields in all 15 rows, but only three numeric scores each; top Bring 4, lead and live outputs remain unchanged. Explicit setter lead case has a meta prior, not a revealed move. Its fresh M11 cached control ran in 4.268s. Audit compared 126,723,125 normalization hits and 32,760 tactical hits, not independent battles. Aegis journal replay reproduced complete inputs/outputs/cache counts in 6.783s. All runs exited zero. Timings are single observations concurrent with other validation, not statistical performance certification or proof of strategic improvement.

## M12.3: historical reconstruction

M9 completed 11/15 structural cases; four skipped because recorded Mega names did not match base preview names. scripts/reconstruct_mega_reveal.py uses hash-verified catalog's exact Mega-form -> base source ID relation, refuses ambiguous/missing/duplicate slots, preserves original preview, and injects only the mapped base slot at reveal. Never treats recorded Mega identity as evidence of activation time or passes future moves/result/timeline into the decision. Mapping provenance stays private.

Four formerly skipped cases now complete audit/cached structural parity with current builds, ordinary GK-01 runtime (not M12 Tailwind semantic candidate), and no imported history. 60 paired full rows and live/core counts identical. Cached Analyze: 4.376, 4.839, 4.861, 7.558 s. Together with M9, 15/15 structural reconstructions, 225 paired recommendation rows cumulatively across milestones. Not a new same-version full historical regression pass. The original Detect + Fake Out case still differs with the current build; Infernape/Corviknight lead recovered in the Mega Sceptile case; choice-lock and other old tactical invariants not certified. No exact historical replay claim, no feedback generated.

## Reproduce

Use existing trusted GK-01 bundle and M10 projection; keep original logs and private fixtures outside Git. Audit default, cached explicit. These are separate validation journals, not normal learning sessions.

    python scripts/check_entry_state.py private/node-gk01-bundle.json private/md
    python scripts/check_md_tailwind.py private/node-gk01-bundle.json private/md
    python scripts/compare_md_tailwind.py private/node-gk01-bundle.json private/md <M11-completed-control> private/new-m12-check
    python scripts/md_tailwind_candidate.py private/node-gk01-bundle.json private/md analyze <draft> private/m12-session.sqlite3 --rivals <six names> --reveal <two names> --cached
    python scripts/md_tailwind_candidate.py private/node-gk01-bundle.json private/md replay private/m12-session.sqlite3 <session> private/m12-replay.sqlite3
    python scripts/reconstruct_mega_reveal.py private/node-gk01-bundle.json private/md <backup> private/new-mega-check --prefixes <local log prefixes>
    node --test tests/entry-state.test.mjs
    python -m unittest discover -s tests -p 'test_*.py'

## Verification and remaining gates

53 Python tests pass locally; 13 new Node tests pass; public CI #317 succeeded on 9cfdc46 including all tests (77 Node + 53 Python by suite count). New JS, generated candidate JS and Python source syntax checks pass. All nine published source/test blobs match executed local files. Original hashes unchanged. M11 full Chromium boot/import and migration checks remain prior results, not rerun in M12. No new full legal cold-start suite or full historical semantic suite. No private records/catalogs committed. No release, main untouched.

Next integrate the resolved state into actual action generation, target selection, damage, speed, field/forward branch transitions and cache identity before removing unsupported-ability guards. Preserve uncertainty about opponent activation and avoid double-applying stages. Then targeted action erasure, Commander denial/Unaware interactions, switches/KO/Costar, existing speed and tactical regression controls, followed by broad authored legal rosters. Verify complete official M-D legality and knowledge, remaining mechanics, raw versus derived adherence, active learning, browser-server E2E and controlled performance before stable release.
