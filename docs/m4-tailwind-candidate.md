# M4.3 — Rival Tailwind semantic candidate

## Reference and scope

Both HTML SHA-256 values and the private backup hash match baseline. The handoff describes an older backup; the current attached backup supersedes it (336 logs, five teams). Prior CI #154 passed on 08a9ca4. M4.2 reproduced the missing Tailwind control flag and undefined opponentControlProfile symbol.

This change is a separate experimental semantic fix, not a parity extraction. It is not wired into the production HTML or the M4.2 generated forward module. scripts/tailwind_candidate.py applies the source only in memory to either exact SHA-allowlisted reference. It requires unique field boundary and both expected response branches. Original artifacts unchanged.

## Design

src/engine/tailwind-projection.mjs takes explicit per-rival confidence, identity and active-field ports. The experimental adapter uses the existing rr23ModeProfile(r,board).tailwind. Reuses RR2.3's .35 threat threshold, the original .62 field coefficient, response value 68 and .68 response coefficient. Both field and response are now scaled by the eligible confidence; this scaling is a deliberate design choice, not calibrated probability or fitted tuning. The field projection retains the maximum across eligible setters, discounted by that setter's denial. Active Tailwind is preserved and redundant setup responses suppressed. TR is not overwritten. No species-name decision rules. Legal-only and weak role options do not create a strong branch.

Legacy confidence and denial providers still have global history/cache dependencies; this does not fix their temporal availability or invalidation. The maximum across setters is a heuristic, not a joint probability. The existing M5.2 response normalization, removal-before-action handling and field aggregation are retained. No game balance/legality update or independent damage changes.

## Targeted results

Four new Node unit tests passed. Both candidate scripts in each reference passed node --check. Fresh offline Chromium boot with teamLabReady true for both control and candidate in both references, zero page errors. Actual targeted fixtures from the legacy catalogs (not legal-roster certification):

| Check | Legacy, both | Candidate, both |
| --- | ---: | ---: |
| Direct revealed Tailwind field projection | 0 | .62 |
| Fully denied setter | 0 | 0 |
| Meta-prior confidence .58 | 0 | .3596 |
| Legal-only confidence .08 | 0 | 0 |
| Other rival with no Tailwind evidence | 0 | 0 |
| Tailwind control response branches | 0 | 1 |
| Denied setter response branches | 0 | 0 |
| Already active Tailwind | 1 | 1 |
| Redundant active Tailwind response branches | 0 | 0 |
| Already active Trick Room | 1 | 1 |
| Tailwind projection alongside active Trick Room | 0 | .62 |

These values describe the heuristic model, not empirical activation probabilities. No test of a full live turn resolving all simultaneous actions.

## Paired full Analyze diagnostics

GK-01 only. Two Aegis previews selected by the stricter M4.1 fixture selector (six recognized, canonically distinct names). Both control and candidate fresh pages imported 336 logs and five teams; execution history and intel cleared before Analyze. Preview index 9 has one eligible Tailwind prior (.58) and one legal-only possibility (.08); index 12 has zero Tailwind confidence in all six entries, verified independently in the imported state. Two paired processes completed with exit 0.

| Metric | Index 9 control | Index 9 candidate | Index 12 control | Index 12 candidate |
| --- | ---: | ---: | ---: | ---: |
| Quartets | 15 | 15 | 15 | 15 |
| Deployment modes | 21 | 21 | 21 | 21 |
| Forward modes | 12 | 12 | 15 | 15 |
| Analyze seconds | 24.539 | 23.706 | 24.892 | 23.017 |
| Page errors | 0 | 0 | 0 | 0 |
| Unexpected console errors | 0 | 0 | 0 | 0 |

Index 9: eight quartet scores changed, largest absolute delta 0.1565020681; same top quartet, lead, primary T1 and selected Live T1 primary/alternative/actions. Full rows differ, as expected for semantic change. Index 12: all 15 saved recommendation rows identical, same selected Live T1. Both are known-team structural smoke tests, not proof of strategic improvement or true historical replay. Live reveal uses first two preview slots, not necessarily a Tailwind setter. Timings concurrent, not controlled performance evidence.

All five new code/test/harness blobs match executed local files (including revised targeted comparator blob 9ed6abb580ff5222f85a00aa29beb2409a539671). Public CI #161 succeeded on 645fd96, before the subsequent targeted-test enhancement. 64 public tests expected (four new).

## Reproduce

    node --test tests/tailwind-projection.test.mjs
    timeout -k 2s 30s python scripts/check_tailwind_candidate.py <trusted-html>
    timeout -k 2s 160s python scripts/compare_tailwind_candidate.py <trusted-html> <local-backup> --team <local-team-key> --preview-index <index>

External timeout required; incomplete execution is NOT VERIFIED. The comparator reports structural success and observed differences, not a semantic pass for every ranking.

## Remaining gates

Keep experimental; no release, no merge. Full I5b Analyze candidate comparison, full historical regression matrix (especially speed-tail and positive controls), legal unseen-team suite, full metadata/migration and persistent-origin checks, current regulation verification, controlled performance and standalone runtime remain pending. No tuning of selection weights or cache optimization. Engine 52 / Schema 36 unchanged, original HTMLs and backup hashes rechecked after tests. No catalog or personal backup published. Next: expand replay fixtures and address remaining tactical damage/action ports, then integrate the approved semantic candidate with a separately versioned generated/runtime path.
