# M23 — consolidated native candidate (2026-12-10)

## One workflow, not five candidate buttons

Select M23 (native-decision-m23-v1) before Analyze. The worker executes:

1. M16 bounded base preview over the 15 quartet finalists.
2. M20 same-lead/Mega reserve comparison of all supported finalists.
3. M22 refine all six lead pairs and initial Mega modes of the winning
   quartet. Reuse its exact previously evaluated fixed mode. The other
   quartet rows remain fixed-lead finalists, not globally optimized.
4. Save the immutable preview before reveal. After selecting the actual
   quartet/lead/initial Mega and the two revealed rival slots, run
   Live T1 using the M22 expanded common response search. Its principal
   and alternative are the actual M23 recommendations.
5. Accuracy masks and resolved conditional T2 are applied to these
   same finalists after selection. Withheld responses are likewise
   evaluated after selection, not used to reselect. These explain
   risk, not a full T2 policy under partial information. All-hit score
   remains the ranking function; no empirical usage probability.
6. Record reveal and feedback under the same M23 revision. M16 remains
   available as a separate control, including its previous diagnostics.

The journal rejects mixed revisions and isolates evidence by revision,
settings, own build, catalog and season/regulation. Exact-preview
counts additionally require ordered rival identities and the same
caller-provided rival draft. Live evidence also requires the actual
bring/lead/Mega and reveal slots and exact plan identity (key and
action records). Feedback available before the original preview only,
exact declared adherence only for Turn attribution. The user may
have selected that plan as a different label in a previous session;
identity, not label, controls matching. Binary yes/no descriptive
Wilson interval only at n>=5; partial and unknown stay separate.
Not a calibrated probability or ranking update. Old records unchanged.
Feedback fields reset to unknown on new sessions; stale save responses
do not render into a newer operation.

Replay supports both revisions without changing the old export format.
It reconstructs the matching policy and compares semantic snapshots,
excluding operational cache metrics. A replay PASS is same-code
reproduction, not historical tactical validity or journal authentication.
Use the exact source checkout and catalog fingerprint.

## Evidence and performance

Public CI includes all JS syntax checks, Python compilation, unit
tests and three real Chromium-to-loopback flows. Source CI builds the
pinned secondary simulator in a separate checkout.

- d90f5ad: 203 Node, 93 Python; both revision replays and mixed-journal
  rejection. 8c62b2a public 48660492841: M23 browser Analyze, reveal,
  feedback and export passed in addition to M16.
- f70fbcc: source 48660851184: 164,840 preview branches (38,120 base,
  95,040 quartet, 31,680 refinement with one reused mode), full source
  fixture coverage 97.78%, 100% covered live hypotheses; 7,776 live
  search branches, 1,680 accuracy branches, 96 conditional continuation
  branches; 22.281 s preview, 1.364 s live. Other run 14.380/0.879 s;
  CI timing varies. No 8 s certification.
- 80658bd: 204 Node, 94 Python; exact-context prior live evidence,
  cutoff, alternate label equivalence, adherence and feedback reset.
- 5fa12cd / fdbff8a / 76e48bb: complete semantic parity including
  trace and ranking for compact JSON damage key. Paired Analyze
  timings (object -> compact): 16.987 -> 14.816 s; 13.675 -> 11.381 s;
  16.505 -> 14.185 s. No branch reduction, identical snapshots and
  operational cache counts. Compact enabled in M23 browser only.
- 76e48bb: deferred trace reconstruction had exact parity but no
  convincing speedup (16.505 -> 16.631 s, 1,050 witness replays).
  Removed rather than keeping an extra operational path.
- fdbff8a / 76e48bb source 48661896772 / 48662143144: three additional
  full-default M23 source-validated rosters, six reveals, zero
  structural failures, 476,506 preview branches. Own Mega candidates
  2/0/1; refined modes 12/6/9. Two brings changed from M16, three
  leads changed. Five of six live plans changed versus M19 on the
  locked M23 selection. Four improved the internal withheld-response
  score, one worsened (-0.078112), and the unchanged plan was equal.
  This is NOT a win-rate estimate or proof of better competitive
  decisions. Preview range 5.029–18.347 s in the first run,
  6.198–21.350 s in the second; Live 0.284–1.641 / 0.388–1.998 s.
  All previous 50 M16 bounded cold-start previews passed unchanged.
- 5f22b42 public 48662893719: 209 Node and 94 Python, real browser
  unified journal and private review synthetic controls passed.
  The full private Aegis run has NOT been executed.

## Local private A/B review

Prepare a JSON file under private/ with the following shape (draft is
the complete exported builder draft; rivalDraft and actualSelection
are optional, and actualSelection.mega must be explicit null or slot):

    {
      "format": "team-lab-private-review-v1",
      "cases": [
        {
          "id": "case-1",
          "draft": { "name": "Example", "members": [] },
          "rivals": ["R1", "R2", "R3", "R4", "R5", "R6"],
          "reveal": [1, 2]
        }
      ]
    }

Replace placeholder members with six real complete builds and rival
identities with actual valid names. Reveal is only supplied after both
previews. Optional actualSelection locks the same four/lead/initial
Mega for both live analyses; otherwise use M16's selection as the
common control. M23's own recommended selection is evaluated separately.
No score subtraction across different board models. No feedback or
historical metadata is supplied to either decision engine.

    node scripts/compare_native_private.mjs private/catalog/showdown-md.json PRINTED_SHA256 private/cases.json private/new-review.json

Output must be a new private JSON report. Only aggregate counts go
to stdout on success. A supported case is structural, not tactical
approval. Do not publish report or source case pack. Use actual build
versions; current build versus historical preview is a diagnostic,
not exact replay.

## Remaining release blockers

M23 is a consolidated experimental candidate, not stable. Keep M16
as default until verified promotion. Negative withheld-response
example retained and disclosed in UI; accuracy disagreement also
disclosed rather than silently reranked. Full 90+ own quartet/lead
search, full T2+ under observable state, adjusted accuracy and
random effects, remaining ability/item/entry coverage and official
M-D legality are partial or unverified. 8 s full default target
not achieved. Learning remains read-only; need real attributable
data and independent semantic controls. Exact I5b/GK-01, current
Engine 52 backup, full legacy import/migration/metadata preservation
and historical regression suite unavailable. Older Engine 51 backup
can only support structural or current-build diagnostics.
No private data committed. Main unchanged.
