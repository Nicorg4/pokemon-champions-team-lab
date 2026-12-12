# M20–M21 — algorithm comparison, continuation and evidence

## Decision boundaries

M20 re-evaluates the fifteen M16 quartet finalists with their actual two
reserves, same lead and initial Mega. All visible rival lead pairs, hidden
base/Mega hypotheses and six possible reserve pairs per hypothesis are
retained. It compares material and discounted next-turn pressure after
actual switching and pivots; it is not a full joint search of all own
leads, nor a complete T2 optimization. The alternative ranking is exported
separately. No change to default M16 recommendations or journal.

After reveal, M20 continues the worst resolved T1 board for each M19
finalist. Enumerate injective own and rival forced replacement assignments
(including exhausted benches); evaluate own replacement before adversarial
rival replacement. Both inter-side orders are stress branches when both
sides replace. Bounded T2 joint actions are selected in the fully resolved
hypothetical board, with visible replacement identities. This is NOT a
pre-reveal policy or a real live T2 recommendation: it knows a simulated
hidden state. T1 is not reranked using that future information. The
continuation does not model all entry orders, late Mega, complete effect
durations or all randomness. Terminal branches are explicit.

M21 compares the two M19 finalists using independent base accuracy events,
per target slot for spread attacks. Enumerates all masks up to six events
per joint action, preserves choice lock on misses and prevents damage,
self drops and pivots when applicable hits fail. Cancelled or blocked
actions don't execute a miss. These weights are conditional base-accuracy
assumptions, not adjusted game accuracy or win probability. No preference
if branch coverage is incomplete. No automatic effect on M16/M19, T2
or Learning. Unknown accuracy modifiers and random secondary effects
remain limitations.

## Verification

- M20.2 dc65c1e: public run 48648809590 (192 Node, 89 Python,
  three real Chromium flows, no page errors); source run 48648809610.
  Real pinned secondary source fixture, 15/15 quartet finalists, 270
  hidden lead/reserve hypotheses per quartet, 95,040 branches, top
  coverage 97.78%. Reserve-aware rank 1 was rank 11 of baseline.
  This shows a different decision, not competitive superiority.
  Comparison 15.904 s, conditional T2 48 branches, 123 ms.
- M20.3: semantic control comparison exact, same branch count and
  complete outputs except operational metrics. Full board memo reduced
  damage calls but slowed measured runtime; removed from M21.3, rather
  than promote a failed optimization. Cheap action threat reuse remains
  opt-in pending latency evidence. Standard comparison uses control path.
- M21.1 9c801ac: source run 48649786057; all preceding mechanical
  comparisons and 50 cold-start previews passed with 551,082 branches.
  New Draco Meteor miss differential passed; 432 accuracy realizations
  in the real source fixture. Both finalists fully covered and the
  conditional preference agreed with the all-hit principal. This is
  a secondary simulator result, not official game certification.
- M21.2 44299da: public run 48650220521, 197 Node and 92 Python,
  three real Chromium flows with no page errors.
- M21.3 5fcf185: public run 48650439624, 196 Node and 92 Python;
  removed one now-obsolete full-board-memo unit test. Source run
  48650439618 is the final threat-only optimization control. A runtime
  below 8 s is not established for the reserve comparison.

## Historical evidence and feedback

Native journal accepts the legacy-style partial feedback label without
rewriting older events. Partial action adherence remains non-attributable
to exact plan execution. Separate primary/alternative Turn counts and a
strict same-full-preview plus selected quartet/lead report supplement the
existing exact-build prior feedback view. All remain shadow evidence.
The recorded preview server-time cutoff excludes its own and later feedback.

Run the new read-only structural audit on a local backup:

    python scripts/audit_legacy_evidence.py private/backup.json

It reports literal normalized preview identities and set equality separately
from metadata flags, without inventing form mappings, changing source rows,
or treating current builds as historical. A recovered older Engine 51 /
schema 36 backup was checked locally with exact audit blob
bc934b1e5aaa0b37621d98bd5d48cfd5fdadda86. Source bytes unchanged.
Private log contents and team-specific report remain local.
Structural review is not historical semantic replay or a training import.

## Release blockers

Exact I5b/GK-01 legacy references, newest backup and projection/bundle
remain unavailable. Full current build imports and historical semantics
NOT VERIFIED. Need actual Aegis/current teams, semantic tactical controls,
full own-lead search with reserves, T2 use without hidden-state hindsight,
opponent priors and additional mechanics, holdout evaluation and active
Learning before certified replacement. No official game certification.
Main unchanged; no private logs committed.
