# M15.2–M15.8 — Independent catalog workspace

## Product boundary

The M15.1 pinned secondary Showdown catalog is now consumed as JSON data,
without executing Showdown, the legacy HTML or the Node compatibility bundle
during ordinary workspace use. The loader requires an explicit SHA-256,
bounded local file, strict JSON keys and pinned format/revision. Hash
integrity is not source authenticity. Generated data remains private.
The source compiler still runs in a separate trusted development checkout;
its dependency security findings remain open.

Regenerate the catalog using M15.1 instructions (canonical move lookup and
new damage metadata added in this iteration), then copy the exact SHA-256
printed by the compiler:

    node scripts/showdown-source.mjs catalog private/showdown-source private/catalog/showdown-md-v2.json
    python scripts/data_workspace.py --catalog private/catalog/showdown-md-v2.json --catalog-sha256 <printed-sha256>

Optionally place a local schema-36 backup as the first positional argument.
Open the printed loopback URL. The source validator CLI is still separate:
a projected audit pass does not execute TeamValidator, certify official
legality, infer opponent probabilities or imply simulation support.

## Functional changes

- M15.2: native catalog indexing, detached results, exact form/species/item
  identities, four moves, SP budget, ability and Mega stone compatibility,
  source-move-pool checks. Unknown remains unknown. No cross-species
  guessing; duplicate National Dex species and items are blocked.
- M15.3: standalone six-build editor, draft JSON import/export, explicit
  preparation of damage scenarios from two selected builds. No write to
  the legacy backup or journal, no Learning or recommendation runtime.
- M15.4: conservative metadata gate for ordinary base-power prefill:
  exclude variable/fixed/multihit, special stats, immunity/STAB overrides,
  conditional move hooks and unsupported targets. Old catalogs without the
  gate can still be audited but cannot auto-prefill damage. Even eligible
  moves are not a guarantee of all mechanic coverage: items, abilities,
  field, type conversion, target count and modifiers remain explicit.
  Actual source testing found conflicting Hidden Power aliases; canonical
  lookup at compilation projects 935 distinct move identities rather than
  951 raw rows. Consumer rejects conflicting identities.
- M15.5: type-only defense, move-type offense against monotypes and Speed
  profiles for zero or exactly one active Mega per mode. Unsupported damaging
  moves listed separately; no tactical score, role inference or probability.
- M15.6: build-only migration from schema-36 source backup, no history or
  manual rules. Explicit legacy Mega metadata required; source-derived
  form-order aliases and base forme labels; all canonical display changes
  shown. Real older Engine 51 backup checked with exact bridge blob
  d8f14189c3093deed47c43b6039e80a0cc056b33: all 5 teams / 30 builds converted,
  all 30 had 66 SP, 7 Mega candidates preserved, raw file and parsed source
  unchanged. This is conversion only, not source audit/legality of private
  builds, and not the current Engine 52 backup.
- M15.7: explicit resolved speed comparison and investment benchmark,
  priority before speed, Trick Room reversal, ties remain ties.
  Current build prefill respects other-stat investments; stages and
  fixed-point modifiers are the M13 candidate, not certified game
  event-order or actual-kernel arithmetic.
- M15.8: offensive and bulk SP budget prefill subtracts existing other
  allocations, no more than 32 per stat, 64 for HP+defense. Benchmarks
  switch nature by selected objective until manual edits detach the source
  scenario. Changing inputs invalidates previous damage/benchmark outputs.

## Verification and limits

M15.7 functional checkpoint ec40894: public workflow 48535341569 passed
158 Node tests, 83 Python tests and two real Chromium loopback synthetic
workflows, zero page errors. Pinned-source workflow 48535341491 passed
actual catalog compilation, one accepted and seven rejected source team
controls, native projected audit, damage prefill, type profile and 88
Mega alias checks. Counts: 1380 species/forms, 398 source-unflagged, 295
source-selectable, 935 canonical moves, 584 items, 318 abilities. Counts
are not official eligibility. M15.8 adds targeted budget, stale-output
and clone authorization tests; see final workflow for results.

No private current kernel, M-D projection pack or latest backup has been
restored. Analyze, Live T1, full historical/cold-start suite, actual
kernel comparisons, active learning and controlled runtime performance
remain NOT VERIFIED. Main and default tactical ranking unchanged.
