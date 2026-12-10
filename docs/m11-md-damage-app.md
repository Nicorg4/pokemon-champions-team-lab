# M11 — Typed offensive mechanics and local M-D validation app

## Sources and scope

Reopened the technical handoff, both original Engine 52 / Schema 36 HTMLs, and the current 336-log, five-team backup. All three SHA-256 values match the registered baseline; older backup references in the handoff are superseded. Reopened the exact M10 projection package and local data, and checked the M10 source blobs on develop. Prior CI #283 passed on ac5a4df. No original file, M10 implementation or normal engine strategy/cache changed. This is a new validation/replay-only candidate on exact GK-01.

The source revision remains smogon/pokemon-showdown@dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24. Inspected the base and Champions mod ability/item files at this commit. Transistor uses a 5325/4096 modifier to the offensive stat for Electric moves, Dragon's Maw 6144/4096 for Dragon moves, for both Atk and SpA. No relevant replacement was found in the Champions mod ability records. Current secondary descriptions also agree (https://www.smogon.com/dex/champions/abilities/ and https://www.championsdex.app/abilities). Inspected the type-item entries for their 4915/4096 base-power modifier; official item membership comes from the pinned 178-name list in M10, not inferred from the generic simulator inventory. Commander and Special Order require separate state-transition work. No current full official roster/learnset validation or full upstream simulator execution.

## M11.1: mechanics

scripts/md_damage_candidate.py applies a versioned overlay MD-2026-12-02-PS-dd7a835-candidate2+typed-offense-v1. It uses the same hash-verified M10 data, exact source anchors, and existing fixed-point chain in damageAttackStat. Rules are keyed by active ability and resolved move type, not species, with canonical aliases and data descriptions. The boost is applied before base damage rather than multiplying final rolls or strategic scores. Other move types are unaffected. Explicitly removes only the two implemented effects from the M10 unsupported-ability guard. This does not certify all exceptional interactions (ability suppression/copying or every damage mechanic). No invented usage priors or observations.

Also exposes ten officially listed held items that the legacy DAMAGE_TYPE_ITEMS formula already modeled but itemKnowledge/aliases did not expose: Silk Scarf, Miracle Seed, Black Belt, Poison Barb, Sharp Beak, Twisted Spoon, Silver Powder, Hard Stone, Spell Tag, Dragon Fang. Only missing official items in the existing generic type-map are activated; existing item records are left unchanged. Adds the existing generic damage-boost capability tag for these items. No new effect for plates/items absent from the official list.

scripts/check_md_damage.py compares the actual worker's damage functions against an independent expression of the existing integer formula. 24 offensive-stat combinations (two abilities, two categories, three stages, with/without Choice item), 48 full roll-array comparisons including off-type controls, 18 type-item checks with matching and mismatching move types, two terrain-resolved type checks, three immunity checks and three actual tactical provider paths (own, rival and RR2.1 forward damage). All passed. The M10 synthetic neutral special fixture had offense 137 and damage rolls 35–42; M11 offense 178 and rolls 45–54. These are synthetic damage inputs, not a matchup-specific damage benchmark. An initial item test used a Normal target for Ghost damage, so immunity prevented testing the base-power modifier; corrected the fixture to a nonimmune target before final PASS. No behavior change for that test correction. This tests arithmetic and connection to the model, not independent in-game confirmation of every effect.

## M11.2: full runtime integration

DamageCandidateSession is a separate FastDecisionSession adapter with validation/replay purpose only. Own builds must pass local and M-D candidate audit; known duplicate National Dex identity/battle-only preview rules checked; missing evidence remains unknown. Metadata lists possible unsupported base rival abilities, not actual or likely ability observations. Not exhaustive for Mega or dynamic ability effects. New knowledge revision, transformed kernel, setup and runner hashes recorded; M10 replay contract left intact.

Four full paired audit/cached cases completed successfully with exact metadata/effective inputs, all 60 paired saved recommendation rows, Live T1 and core forward/risk/joint counts equal. Audit recomputed 129,751,790 normalization hits and 32,556 tactical hits with zero differences. These counts are repeated call checks, not independent battles.

| Fixture | Audit Analyze s | Cached Analyze s | Name hits audited | Risk hits audited |
| --- | ---: | ---: | ---: | ---: |
| Aegis existing M10 control | 49.350 | 6.316 | 44,225,097 | 11,172 |
| M10 authored team vs M-D preview | 30.454 | 3.794 | 28,038,958 | 6,888 |
| New typed-offense roster vs M-D preview | 31.304 | 4.268 | 28,105,004 | 7,224 |
| New typed-offense roster vs TR/sun preview | 34.065 | 5.228 | 29,382,731 | 7,272 |

All eight processes exited 0, no unexpected worker diagnostics. Both first two cases also preserve exact M10 cached preview, live and core counts; knowledge/coverage metadata differs intentionally. The M10 opponent preview contains a possible Transistor user, but the selected rankings did not change, so no claim of strategic improvement from that case. The direct damage/provider tests exercise the modified effect. New roster constructed by replacing two slots of the M10 authored configuration with fresh Regieleki/Regidrago builds (Magnet/Dragon Fang, respective abilities), and Sharp Beak for Flamigo. No manual rules/history. Not a complete legal-team or competitive validation. Times are single observations, not randomized repeated performance certification.

scripts/replay_md_damage.py re-executes from the captured projected configuration and pinned version into a new journal. The new roster's M-D matchup replay matched complete inputs, 15 rows, Live T1 and all cache/core counts; 4.593 s Analyze.

## M11.3: local validation app

scripts/md_local_app.py is a separate loopback-only server reusing Application, Server, Journal and the M11 candidate. Requires the existing exact M10 projection files and GK-01 bundle. Restricts Season/regulation labels to M-9/M-D and explicit audit/cached modes. Audit is the UI default. Validates no existing normal/feedback or foreign revision records in its journal; cannot submit feedback. Candidate drafts are stored separately and bound to the transformed kernel hash, not the original bundle. Existing backup remains read-only. Legacy imported builds can be inspected/audited; save creates a new candidate revision. Own unknown evidence may remain a warning, not a legality verdict.

Builder returns separate local-ready, candidate-ready, rule errors, unsupported-effect and unknown-evidence fields. Preview precheck reports recognized identities, duplicates, battle-only and National Dex rules before beginning the worker/session; known invalid preview does not create a journal event. UI app/app.js and builder.js display explicit M-D validation banner, fixed context, possible base rival ability gaps, rule errors and unknowns, hide feedback and retain standard mode behavior when the standard server is used. Unknown or unmodeled effects may still materially affect recommendations. No public service or multi-user/security-sandbox claim.

Real local API smoke scripts/check_md_app.py passed from an empty source backup: new typed-offense revision saved, missing official item and unsupported ability build rejected, duplicate National Dex preview and normal mode rejected, no invalid decision event, save blocked during active preview, Analyze 4.220s, 15 complete recommendation rows equal to control except intentional new teamKey (asserted), effective inputs/metadata and Live T1 equal; feedback rejected and no feedback event; revision/decision recovered after restart; original empty input bytes unchanged. This is actual HTTP client/server execution. Offline Chromium scripts/check_md_app_ui.py with synthetic replies passed validation banner, audit default, fixed labels, rule and preview error display, possible Commander warning, no feedback and mobile layout; old standard app and builder UI smokes also passed. Direct browser-server E2E remains NOT VERIFIED due prior environment restriction; no bypass attempted.

## Import and test integrity

Both original HTMLs: 2/2 embedded scripts pass node --check; real offline Chromium teamLabReady true; full 336-log/five-team import, all historical IDs and five engine metadata fields preserved, zero page/unexpected console/dialog errors. Re-ran the 12-field Node/Chromium migration comparison in both originals: exact browser-vs-Node equality; raw source equality still DIFFERENCES on 181 timelines (508 own + 508 rival attemptedMove keys added) and ten adherence records (partial->exact 5, own->exact 3, own->partial 2, matchedActions changes, targetMismatches removed in five). Not a new M11 regression; existing legacy normalization. Preserve raw archive, do not use derived labels as confirmed learning evidence. No complete persistence-origin test or exact historical replay certification. Original file hashes unchanged at final check.

48 Python tests passed locally (four new) plus existing 64 Node tests in public CI. All local Python scripts compile; both app JS, transformed kernel and original scripts pass syntax checks. Nine new/updated source/test/UI blobs verified equal to executed local source, and M10 catalog/runner blobs unchanged. Public CI #298 passed on 0ed4408. Private fixtures, journals, generated kernel, and full third-party catalog not published.

## Reproduction

Reuse M10 projection package (seven hash-pinned files) under private/md, exact GK-01 bundle, trusted local backup, Linux, Python 3 and Node 22. Separate validation journal/drafts.

    python scripts/check_md_damage.py private/node-gk01-bundle.json private/md
    python scripts/md_local_app.py private/node-gk01-bundle.json private/md private/backup.json private/md-validation.sqlite3 --port 8765
    python scripts/replay_md_damage.py private/node-gk01-bundle.json private/md private/md-validation.sqlite3 SESSION_ID private/md-replay.sqlite3
    python scripts/check_md_app.py private/node-gk01-bundle.json private/md <matching-M11-control> private/new-md-test
    python scripts/check_md_app_ui.py
    python -m unittest discover -s tests -p 'test_*.py'

Open the printed loopback address locally; use explicit audit/cached validation mode. Do not expose to network. This is not normal gameplay/learning mode or a stable release. Existing local_app.py and old reference files remain the normal paths.

## Next gates

Commander, Special Order, Costar and other state-dependent abilities/items/moves remain incomplete. Need source-backed event/state transitions, effect coverage including Mega and opposing hypotheses, full official legality and fresh meta priors. Tailwind candidate M4.3 still separate. Historical semantic invariants, unresolved Luca/Feint and strict Mega identity skips, active learning attribution and broader legal cold starts remain open. Need safe cache scope and controlled performance repetitions plus browser-server E2E. No new historical suite rerun in M11, no release or main merge. Engine 52 / Schema 36 unchanged.
