# M4.2 — Effective forward board and joint-risk mechanics

## Scope

Both immutable HTML references and the 336-log, five-team backup match their registered hashes. The technical handoff was reopened; its older Engine 51 backup reference is superseded by the current attached data. Engine 52 / Schema 36 unchanged. Prior CI #146 passed on 18250d5.

scripts/generate_forward_mechanics.py extracts the effective M5.1/M5.2 board simulator with RR2, RR2.1 and RR2.3 forward wrappers, plus RR2.3 scenario mode risk, RR2.4 action erasure risk and RR2.5 joint turn adjustment. The six forward sections and two risk sections preserve source order, including function reassignments. It replaces direct reads of state.speedSimulation and state.rivals with explicit read ports. Both SHA-verified references produce byte-identical local source, 55,971 bytes, SHA-256 024aeef50cfb05dec500c7da927feaae9676498a0f5362f24d003c873b8ca194. Both pass node --check. Local TypeScript name-resolution diagnostics were used to enumerate remaining external identifiers; no unresolved identifier diagnostic remained after binding them as ports. This is not strict type-check certification.

Generated factories retain the legacy rules, including survival heuristics, outgoing/incoming events, HP and stage projection, bench transitions, response branches, field and initiative, choice lock, Unburden and critical control assignment. They do not implement independent damage calculations, complete action generation, the entire tactical pair score or all matchup/learning dependencies. Context reads through the injected legacy functions may still access global state. Generated source stays under private/; no catalog or personal data published.

## Completed integration

scripts/compare_forward_mechanics.py extends the stricter M4.1 harness. It uses fresh real offline Chromium pages, imports the same backup and chooses a six-recognized-rival preview from the local team logs. It clears execution history/opponent intel before Analyze. It substitutes the published Selection/Lead/Opening/Forward coordination and the generated forward/risk mechanics for the candidate. The adapter instruments the effective forward board function, scenario risk and joint adjustment in both pages; all complete JSON-serialized forward return values are compared in call order, not just the final selection penalty. Risk and joint call counts are compared, but their individual results are not exhaustively traced. Saved recommendation rows, progress and selected Live T1 primary, alternative and actions must also match.

| Fixture | I5b control | I5b hybrid | GK-01 control | GK-01 hybrid |
| --- | ---: | ---: | ---: | ---: |
| Imported logs | 336 | 336 | 336 | 336 |
| Imported teams | 5 | 5 | 5 | 5 |
| Distinct quartets | 15 | 15 | 15 | 15 |
| Deployment modes | 21 | 21 | 21 | 21 |
| Forward-evaluated modes | 17 | 17 | 17 | 17 |
| Complete forward return values | 57 | 57 | 57 | 57 |
| Scenario risk calls | 516 | 516 | 516 | 516 |
| Joint turn adjustment calls | 8,845 | 8,845 | 8,845 | 8,845 |
| Analyze seconds | 31.316 | 30.531 | 31.162 | 31.151 |
| Page errors | 0 | 0 | 0 | 0 |
| Unexpected console errors | 0 | 0 | 0 | 0 |

Both paired comparisons completed with exit 0. All 30 saved recommendation rows, 114 complete serialized forward return values, 35 progress yields per reference and selected Live T1 outputs matched exactly. No claim that 17,690 joint calls represent separate differential comparisons or battles. This is one Aegis preview per reference, with zero execution history, not a genuinely unseen legal team. Timings are concurrent and instrumented, not a controlled benchmark. Expected blocked-resource console errors are excluded.

scripts/check_generated_forward.mjs also passed in Node without browser or private data: Focus Sash single and double hit, Disguise, stage changes, choice-lock penalty and low-survival suppression, terrain Seed/Unburden and setup-denial versus passive-line adjustment. Synthetic ports deliberately simplify mechanics; not game-accuracy or legal-team certification.

## Reproduced legacy Tailwind defect

The first integrated run completed the control in both references but failed when constructing the candidate ports because opponentControlProfile is undefined. Inspection found this identifier is referenced by m51FieldProjection but is never defined in either reference. The effective controlProfileForPair includes a set of signals but does not supply a tailwind boolean. Thus the conditional projection branch is normally disabled. To preserve parity without hiding this bug, the revised comparison harness resolves the undefined port lazily, retaining the legacy failure if the branch is invoked. Only the successful revised runs are counted as parity passes.

scripts/probe_forward_tailwind.py independently reproduced the behavior in both original HTMLs, without importing personal data. A recognized Tailwind-associated opponent (Whimsicott fixture, explicit Tailwind input) yielded:

- control.signals.has('Tailwind') = true;
- own property tailwind absent;
- m51FieldProjection().rivalTailwindProbability = 0;
- typeof opponentControlProfile = undefined;
- forcing the missing flag true triggered ReferenceError for opponentControlProfile, caught by the diagnostic.

This is a concrete missing-control-contract issue, not proof that every Tailwind matchup is wrongly recommended. Other speed/mode-risk subsystems already model Tailwind. In particular, M5.2 response distributions also consult ctl.tailwind. Fix in a separate semantic change: expose a per-rival control profile from existing observed/prior signals or verified capabilities, not legal-only possibilities, and use it consistently in field projection and response branches. Preserve the existing weighting unless evidence requires adjustment. Validate a revealed setter, denied setter, active Tailwind, no setter, and TR interaction; run historical and positive controls before integrating. No Tailwind scoring or behavior fix included in M4.2.

## Reproduction

All four published script blobs match the locally executed source. Use the trusted references and local-only backup. Generated source should not be published.

    python scripts/generate_forward_mechanics.py <trusted-html> private/generated/forward-mechanics.mjs
    node --check private/generated/forward-mechanics.mjs
    node scripts/check_generated_forward.mjs private/generated/forward-mechanics.mjs
    timeout -k 2s 25s python scripts/probe_forward_tailwind.py <trusted-html>
    timeout -k 2s 180s python scripts/compare_forward_mechanics.py <trusted-html> <local-backup> --team <local-team-key>

Repeat each reference separately for independent timing. Incomplete or timed-out execution is NOT VERIFIED. Public CI can syntax-check these scripts and run the existing 60 public tests; the generated-module and private Chromium checks remain local.

## Remaining functional gates

The detailed damage, tactical pair score chain, action generation, live board recommendation coordinator, global-cache/evidence adapters and learning remain legacy or only partially extracted. M4.2 does not provide a standalone battle runtime. No new current-regulation validation, full migration metadata checks, persistent-origin tests, historical regression suite, genuinely unseen legal cold-start suite or controlled speed benchmark. The prior cache candidates are unintegrated. Target Analyze <8 seconds remains unmet. Original reference HTMLs and backup unchanged; no merge.

Next: repair the Tailwind contract separately with targeted and historical tests, then move the remaining tactical score/action and damage ports behind an isolated runtime adapter. Prioritize a runnable vertical integration over isolated helper extraction; maintain explicit availability boundaries and complete regression gates.
