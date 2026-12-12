# M13.1 — Resolved entry-state consumer ports (partial)

## Evidence and scope

M12 implements explicit resolved events; the legacy forward/risk interfaces still
consume independently derived actions, speed and damage state. Wiring a stage
multiplier blindly into those interfaces risks double applying boosts or allowing
an action from an unavailable occupancy. Slow Start is especially important:
the M12 factor is returned by the model but not consumed by legacy arithmetic.

Add a narrow detached adapter in `src/engine/entry-projection.mjs` with:
- entry-state action/switch gates (not full move or replacement legality);
- explicit ordinary foe-attack target resolution, including actual occupancy IDs
  and per-target stage input;
- a legacy damage patch for supported stage/spread cases, rejecting non-unit
  Slow Start offensive factors instead of silently dropping them;
- an explicit speed-stage/factor port;
- a versioned resolved-entry-state key fragment, excluding audit history but
  including turn, topology, abilities, stages, timers and cancellation.

The caller supplies already-resolved state, attack class, action and slot.
Unknown target classes and default retargeting are unresolved, not illegal.
No opponent ability inference, move effect guessing, fitted coefficients or
species-name strategy rules are introduced. The key is not a complete tactical
cache key: field, HP, builds, items, move details and evidence must remain in the
outer context.

## Verification

`node --test tests/entry-projection.test.mjs` exercises eleven synthetic tests
covering gates, redirect, spread, same-turn cancellation, replacement, unsupported
classes, separate physical/special stage inputs, Slow Start, key invalidation
and immutability. Public CI includes this suite. This document is not an assertion
that CI has passed.

The private I5b/GK-01 HTML, current backup and M-D projections were not mounted
in the new development environment. No private baseline regeneration, real
damage/speed integration, Analyze, Live T1, replay, Chromium or historical/cold
start regression was performed for M13.1. All such checks are NOT VERIFIED.
No change to M12, main, existing rankings, guards or default app.

## Next boundary

Connect the adapter to a separate generated-runtime diagnostic using the exact
private bundle. Compare the real damage stage and target count paths against
the existing M12 check, then integrate action generation and resolved branch
transitions under a separate validation-only runner. Implement Slow Start in
the actual stat/rounding consumers before allowing physical damage through.
Preserve critical/Unaware and ability suppression semantics; do not remove any
unsupported effect guards until the corresponding real action/damage/speed/
forward and regression checks pass.

## M13.2 — actual-kernel diagnostic bridge (not yet executed)

`scripts/check_entry_projection.py` builds a separate diagnostic from the
unchanged M12 fixture check and the M13 adapter. It runs the original direct
stage-input path and the projected action path against the same M11 kernel,
compares the complete diagnostic result, and checks Commander redirection,
action cancellation, switch locking, cache fragment invalidation and speed
stage projection. Exact source anchors fail closed if the original check changes.
The projected path still uses unstaged stats and the existing kernel's rounding,
rather than multiplying damage after the fact.

    python scripts/check_entry_projection.py private/node-gk01-bundle.json private/md

The three Python tests check anchor replacement, fail-closed behavior and
generated JavaScript syntax. They do not execute private damage calculations.
Actual-kernel diagnostic execution, actual speed arithmetic and ranking
integration remain NOT VERIFIED until the trusted private inputs are available.

## M13.3 — ordered resolved-event plan

The existing M12 occupancy check only rejects duplicate *current* IDs, so a
later entrant could reuse a departed ID. Its Mega event also records ability
but does not replace form identity. The separate `entry-branch.mjs` layer
tracks lifetime IDs and requires explicit Mega form/ability identity. No
changes to the M12 component or prior runtime/replay contracts.

The plan executor consumes a caller-provided action/event sequence, reprojects
each selected action immediately before resolution, and cancels removed or
unavailable occupancies. A switch must replace its own slot; replacement IDs
cannot inherit selected actions. Resolved effects can affect later damage
projection. Unknown resolution stops the branch without inventing a neutral
outcome. Branches are detached, with a versioned state/lifetime key fragment.
Actual move selection, event ordering, damage, status effects and eligibility
remain external; an explicit plan is not an autonomous full-turn simulator.
Forced switches are not supported. Eleven synthetic tests exercise these
contracts. No ranking activation.

## M13.4 — action budget and resolved stat arithmetic

The branch key now includes the spent action IDs as well as the lifetime
occupancy IDs. Continuing an incomplete plan in the same turn cannot repeat
an executed or blocked action. An explicitly resolved end-turn resets the
action budget; an unresolved action is not silently consumed.

`entry-stat.mjs` implements the staged integer stat and 4096 fixed-point
modifier arithmetic already exercised by the M11 attack-stat diagnostics.
The adapter exposes a resolved physical attack modifier and a speed-stat
candidate with explicit external modifiers. Slow Start remains a timer-based
effect, not a species-name shortcut. Current secondary reference:
https://www.pokechamp.gg/database/abilities/slow-start (five turns, Attack
and Speed halved). The speed rounding candidate is not yet checked against
the actual Champions speed consumer. Critical hits, Unaware and eligibility
remain external; no final damage multiplier or production activation.
Five stat tests (including 637 arithmetic comparisons) and one additional
branch action-budget test were added.

## M13.5 — isolated Slow Start damage-kernel diagnostic

Tightened the branch action budget: IDs present at the start of the plan's
turn are the only eligible selected occupancies across split plans. New
entrants cannot obtain extra actions; explicit end-turn renews eligibility.
This assumes the branch begins after the caller resolves turn-start entries.
Spread projections now present targets in stable slot order, consistent with
the sorted state key (not a claim about hit resolution order).

`scripts/check_entry_slowstart.py` inserts a scoped fixed modifier into the
exact M11 offensive-stat anchor, not into final damage. Only a resolved
physical Slow Start modifier can enter the scoped call. Consumption is
checked; nested scope, wrong ability/category, duplicate consumption and
missing consumption fail closed, with scope restored on exceptions. Immune
or unsupported results may skip attack-stat calculation. Unscoped M11 calls
are unchanged; guards and normal sessions are not touched.

    python scripts/check_entry_slowstart.py private/node-gk01-bundle.json private/md

The private diagnostic will compare 20 stage/category/item combinations
against the known M11 rounding and neutral damage rolls; it also checks
scope restoration and expiry. Public tests exercise the actual inserted scope
with synthetic calls, exact anchors and generated-source syntax, plus the
two action-budget/ordering controls. Real kernel execution and speed
consumer integration are NOT VERIFIED; no ranking change.

## M13.6 — operation-owned resolved-plan cache

`entry-plan-memo.mjs` provides bounded, opt-in memoization for the explicit
branch executor. Audit mode is default; cached and off modes are explicit.
The caller must create a new memo owner for changed field/build/item/evidence
context and resolver semantics. The key includes the versioned branch
fragment and exact JSON input/plan (including audit events and actor order)
because complete returned traces and the resolver may observe them. An
incomplete branch is never cached. Results are detached; audit recomputes
and compares full results, failing on disagreement. This is not connected
to the production risk cache and has no performance certification.

The first M13.4 CI comparison failed on JavaScript signed zero in the
synthetic reference (Math.ceil can return -0); normalized mathematical zero
in the test oracle, without changing stat arithmetic. Six cache tests added.

## M13.7 — private environment preflight

`scripts/check_private_inputs.py` checks the exact trusted GK-01 bundle,
seven pinned projection files, both registered HTML hashes and structural
engine/schema-36 backup inputs. It prints only statuses, projection
filenames and aggregate backup counts; no raw data, paths or player notes.
A log count below the prior M12 baseline is flagged, but a larger count
does not certify freshness. Diagnostic, session and legacy input readiness
are separate; an unavailable check exits nonzero. It never claims runtime,
legality or historical regression verification.

    python scripts/check_private_inputs.py --require diagnostics
    python scripts/check_private_inputs.py --require session --backup private/backup.json
    python scripts/check_private_inputs.py --require legacy

With verified diagnostics inputs, run M12 entry, M13 differential and M13
Slow Start diagnostics first. Then integrate the exact generated forward
ports in a separate validation runner, including real speed consumers and
critical/Unaware controls; test broad cold starts, historical semantics and
performance. A private diagnostic does not need the personal backup, but
sessions and legacy comparisons do. Six Python preflight tests added.

## M13.8 — ordered branch to real damage diagnostic

`scripts/check_entry_branch.py` reuses the exact M12 catalog fixture and its
real damage controls. Two explicit branches call the M11 damage query
through the new action projection: Commander active (blocked passenger,
spread on one target, host action), and a resolved hit that KOs a host at
one current HP (no cancelled action restoration, passenger targetable
for the later opposing single-target attack). Four projected damage calls
are compared with direct damage rolls. No autonomous accuracy, HP evolution,
event ordering, inferred enemy ability or ranking is asserted.

    python scripts/check_entry_branch.py private/node-gk01-bundle.json private/md

Two public Python tests check source anchors and generated branch closure
syntax. Actual real-kernel execution remains NOT VERIFIED until the
private bundle and projections are restored.
