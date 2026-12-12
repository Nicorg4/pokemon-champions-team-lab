# M19 — reserve-aware Live T1 candidate

## Problem and scope

M16's material and next-turn option value use only active actors. Its
reserve-pair fresh-entry coverage heuristic is not actual switching.
M19 adds an opt-in board with exactly four explicit roster identities
per side. It does not replace standard Analyze, its Bring 4 ranking,
or the M16 journal and replay. No team-specific strategy branches.

- Active occupancy and persistent roster IDs are separate. A selected
  foe target follows its field slot after a hard switch or pivot.
- Switches precede moves; HP, status, consumed item and form persist;
  stat stages, choice lock and supported volatiles reset. Incoming
  actors do not inherit the outgoing actor's pending action.
- Entry activates supported abilities, terrain seeds and Commander.
  Regenerator and Natural Cure are represented on exit.
- U-turn, Volt Switch and Flip Turn use the ordinary resolved damage
  path, then switch on a successful hit. Parting Shot lowers Atk and
  SpA then switches if an applicable drop succeeded. Protection and
  immunity prevent applicable pivots. Unsupported reflected, reversed
  and Mirror Armor Parting Shot cases are not modeled.
- Hard-switch traps and Commander restrictions are partial.
- Explicit fainted replacement API validates distinct destinations.
  The comparison does not automatically choose forced replacements.
- Incoming actors retain the first move opportunity for Fake Out.
- Planned replacement IDs must belong to the acting side's live
  reserves. Two simultaneous actions cannot reserve the same actor.

## Integration

Run the standard native Analyze, lock actual Bring 4 / lead / initial
Mega, reveal two opposing slots, and run Live T1. Then select
**Comparar con reservas**. Its worker evaluates 6 potential rival bench
pairs per build/Mega lead hypothesis, including supplied rival drafts.
These are stress hypotheses, not observed enemy Bring 4. Synthetic
bench profiles do not imply legal joint sets or usage. No late Mega.
Own plan identity, including explicit replacement destination, is fixed
across hidden hypotheses. Opponent joint-plan search is bounded.

The reserve board values all four selected identities' material and
the active actors' discounted next-turn damage pressure. This is not
complete T2 search. The new bounded action pool preserves representative
switch and pivot candidates, not every possible joint action. Default
bounds for comparison: own 8 / rival 6 / group 12. It does not change
the pre-reveal selection or standard live result. Export format
team-lab-native-reserve-comparison-v1 is separate from the journal;
no learning, replay certification or feedback attribution for it yet.

## Verified checkpoint

Commit e3cdaef, 2026-12-10:
- Public workflow 48639778100: 187/187 Node tests, 89 Python tests,
  three Chromium loopback flows including reserve comparison/export,
  journal feedback and cancellation; zero page errors.
- Source workflow 48639778103: previous default fixture 38,120 branches,
  15/15 quartets, Analyze 2.000 s, Live 5 ms. Reserve comparison:
  12 hypotheses, 576 branches, coverage 1.0, 127 ms. Single fixture,
  not a general latency or tactical quality guarantee.
- All previous 50 cold-start structural previews pass; reduced bounds,
  551,082 branches, Analyze 630–1127 ms, Live 1–8 ms.
- Three source differential reserve turns match active/reserve HP and
  stages: hard switch, U-turn, Parting Shot. Initial Mega reserve-pool
  omission was detected by a unit test and corrected before this pass.
- a00126f adds invalid-action controls and four additional source
  comparisons. Consult its CI results; do not count pending checks as pass.

## Remaining

Actual historical I5b/GK-01 private inputs and latest backup are still
not restored. Aegis current builds and historical full-engine
recommendations are NOT VERIFIED. The original ranking, private data
and main are unchanged. No official game certification. Partial
mechanics include limited trap/entry order, incomplete ability and item
coverage, no hazard model, no dynamic pivot destination choice, no
automatic forced replacements or later Mega, no stochastic accuracy,
no full T2 search. The next block should compare reserve-aware preview
ranking and two-turn plans against semantic controls before promotion.
