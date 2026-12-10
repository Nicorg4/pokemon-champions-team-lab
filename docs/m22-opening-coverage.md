# M22 — opening coverage and lead refinement (2026-12-10)

## Problem and change

M16/M19 bounded candidate generation fills the immediate-offense/focus
slots first; with a tight cap some essential control actions are never
simulated. Reserve destinations and target choices also compete for the
same limited pool. M22 preserves the baseline pool and adds candidates
using marginal distinct action coverage, where identity includes actor,
move, target and reserve destination. No new species-specific rules or
weights. The tactical challenge selects a single plan common to all
covered hidden hypotheses.

The challenge reproduces the M19 winner on its narrow responses, then
reevaluates it and up to 24 own candidates against a union of the narrow
and wider opponent pool (24 per hypothesis, plus any narrow witnesses).
It reports joint-action universe and coverage, excluded hypotheses, and
worst/mean in the same model. Nonnegative in-model improvement is expected
by construction because the baseline is retained. It is NOT a proof of
competitive superiority. Base damage rolls remain adversarial conditional
on hits. The rival pool remains bounded.

After selection, sample up to 16 omitted responses per hypothesis from
the threat-ordered list, without scores or candidate identity determining
the sample. Evaluate baseline and selected plan only; no reranking or
learning. This withheld-response check is an internal model stress test,
not independent battle evidence. If no omitted responses exist, report
that explicitly. No claim of full minimax.

## Selection refinement

M20 ranked all 15 quartet finalists but fixed the M16 lead/Mega. M22 can
refine one explicitly selected quartet across all six lead pairs plus
each possible initial Mega. Same M20 score and bounds (6/4/6) and full
rival lead/reserve stress set. Exact threat reuse, previously compared
with M20 control, is enabled here. No new information from reveal.
All modes attempted, excluded and ranked are reported. This is not
joint exhaustive optimization of every quartet.

Browser: after comparing quartets, select one, evaluate six leads, and
optionally use the refined selection in Live. This changes the actual
selection controls only, before reveal; the original preview and journal
remain M16. If using a different M22 tactical plan, report it as own
rather than incorrectly crediting an M16 principal/alternative. Separate
exports for both diagnostics. Candidate learning remains inactive.

## Verified checkpoints

- fc464ec: public 48657505520 and source 48657505534 passed. Authored
  reduced-pool control recovered Fake Out to deny a fast lethal threat;
  Inner Focus negative control. Real source fixture kept the M19 plan.
- e5b71d4: public 48658171878 (201 Node, 92 Python, three Chromium
  flows, no page errors) and source 48658171925 passed. Wide Guard
  semantic positive/negative controls and two more actual source
  differential guard comparisons passed. Real fixture: 12 hypotheses,
  24 own candidates, 288 response plans of 888 possible, 7,488 search
  branches, 511 ms. 192 of 600 omitted responses sampled after selection;
  baseline and candidate identical, delta zero in both comparisons.
  All 50 previous cold-start previews passed, 551,082 branches.
- 267b4be: public 48658473873 passed, including synthetic nine-mode
  refinement (six base lead pairs and three initial Mega modes).
  Source run 48658473768 is the separate refinement/catalog verification.
- ed47d1b: public 48658624274 passed (202 Node, 92 Python, three
  Chromium loopback flows, no page errors). Browser covers refine,
  export, use selection, challenge, journal feedback and cancellation.

## Promotion and release gates

Default M16 ranking, journal and legacy path unchanged. Need independent
semantic holdouts across varied teams and real logged decisions, exact
current private baseline/backup, actual game legality, and explicit
versioned attribution before promoting the tactical candidate or applying
learning. A single synthetic positive control with smaller bounds is
not proof that the default M19 pool fails the same case. A full
M20/M22 combined search under eight seconds is not established.
No complete T2 optimization or RNG model. Do not claim stable
replacement, official-game certification or exact legacy parity.

Only the older Engine 51 backup remains available for read-only
historical review. Exact I5b/GK-01 and current Engine 52 backup not
available. No private logs published; main unchanged.
