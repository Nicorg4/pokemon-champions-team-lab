# M5.2 — Generated mechanics in local runtime and linked decision records

## Scope and sources

Both original reference HTML SHA-256 values and the private backup SHA-256 still match baseline; current backup contains 336 logs and five teams, superseding the older handoff. Previous CI #172 passed on c79a2b1. Engine 52 / Schema 36 unchanged.

The local runtime now accepts an optional --generated-mechanics flag. runtime_mechanics.py builds the exact M4.2 generated forward/risk module in memory from the SHA-allowlisted reference, binds its explicit ports, and replaces the effective m51ForwardBoardState, rr23ScenarioModeRisk and rr25JointTurnAdjustment within the fresh browser only. The adapter counts actual calls and requires all three to be exercised in a full generated-mechanics run. The local generator blob matched the published 9034737; GK-01 generated 55,971 bytes with the registered SHA-256 024aeef50cfb05dec500c7da927feaae9676498a0f5362f24d003c873b8ca194 and passed node --check. The previous five coordinator source files remain unchanged. Default mode retains M5.1 mechanics; --legacy and --generated-mechanics cannot be combined.

The known undefined opponentControlProfile branch is resolved lazily as in M4.2; M4.3 Tailwind repair is NOT integrated. This preserves legacy behavior for parity. Damage, action generation, remaining pair scoring, field/context, opponent evidence, learning and Live T1 still need legacy providers. No standalone runtime or new engine release.

## Decision record contract

decision_snapshot.py adds schema-1 linked records to local runtime JSON. Before the first Analyze generator step, capture a detached copy of the projected backup (one roster, no execution history or accumulated intel), actual imported team/builds, weights, advanced and algorithm configuration, resolved preview, season, speed state and metadata. Also record reference, coordinator bundle, generated source, adapter, runner and snapshot code SHA-256 values. UTC capture time is the local runtime's wall clock, not a claim about an original in-game decision. Complete the preview record with a digest of the actual output; the reveal input is captured separately before calling Live T1 and references the completed preview hash. Reveal never enters the preview inputs. The record digests preserve JSON object insertion order, since it may matter to legacy enumeration. This is a versioned Python serialization convention, not a portable canonical JSON standard. Verify both records and outputs. The digests detect content changes relative to the recorded hashes, not authenticity or malicious recomputation. Records are mutable JSON objects with tamper-evident hashes, not immutable external storage or signed timestamps.

replay_local_runtime.py verifies the stored record, reference and coordinator hashes, then re-executes using the projected backup embedded in the record (not the original backup). It compares all captured input/provenance fields, complete preview/live and mechanics counts. Other recorded source hashes are compared after execution. Browser/runtime environment versions are not yet pinned by this schema. This is exact repeatability of a newly captured no-history local decision in the tested environment, not historical replay certification for old logs, nor a complete snapshot of arbitrary live battle state. Records contain private team data; keep them under private/ and never commit them.

## Actual integration results

Used saved completed M5.1 hybrid outputs as controls, not fresh simultaneous controls. Final three independent generated-mechanics Chromium runs imported the same projected one-team input and specified the exact same season, six recognized opponents and revealed pair as their controls. All exited 0, zero unexpected page/console errors/dialogs.

| Case | Reference | Rows | Deployment modes | Forward modes | Board calls | Scenario risk calls | Joint calls | Analyze seconds |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Aegis | I5b | 15 | 21 | 9 | 33 | 519 | 8,465 | 30.722 |
| Aegis | GK-01 | 15 | 21 | 9 | 60 | 519 | 8,492 | 30.549 |
| Mixed roster | GK-01 | 15 | 15 | 10 | 36 | 360 | 5,729 | 20.944 |

All three matched full parsed metadata, 45 complete saved preview rows, mode/forward counts and selected Live T1 including actions/warnings. All three new decision records verified. Counts are actual calls, not individual differential comparisons. The mixed roster remains the M5.1 composition using existing builds, empty manual synergy/turn maps and no ruleProfile. Not independently current-legal. The initial two exploratory runs also completed, but I5b was supplied a different revealed lead than its control; only its preview comparison was valid. Corrected the fixture using the saved control reveal; final comparisons above are on matching inputs. The initial record serializer also sorted keys; changed it to preserve order before final runs. No initial run counted toward final 45.

Replayed the final mixed-roster GK-01 decision record from its embedded projected inputs, without loading the original backup. Exit 0, 15 rows and full Live T1 matched, all input/provenance fields and generated-mechanics counts matched; Analyze 18.208 s. This is one actual repeatability check, not a full historical suite.

Five new Python unit tests passed: detached capture, output/input changes, phase linkage, object order, malformed records, top-level metadata and reference integrity, non-finite inputs. Local Python discovery 9/9, all local coordinator syntax checks and Python compilation passed. Public CI #180 passed, 64 Node tests and 9 Python tests. All five new or updated module/test/runner Git blob hashes match locally executed files. Timings are concurrent or separate exploratory runs, not controlled performance improvements.

## Reproduction

Use trusted inputs only, with an external timeout (incomplete execution = NOT VERIFIED).

    timeout -k 2s 130s python scripts/local_runtime.py <trusted-html> <local-backup> --team <key> --season <label> --rivals <six-names> --reveal <two-names> --generated-mechanics --out private/decision.json
    timeout -k 2s 100s python scripts/replay_local_runtime.py <trusted-html> private/decision.json

Keep the exact code revision and reference with the private record; do not treat its hashes as a signature. CLI default and legacy branches now also capture records but were not separately browser-rerun in this milestone; earlier M5.1 results remain scoped to that version. Preview-only mode not newly exercised. No changes to original HTML, original backup, engine or schema. No private data/catalogs committed.

## Next gates

Extract remaining tactical damage/action ports and remove dependence on legacy DOM/global state. Integrate the Tailwind semantic candidate only after targeted and historical gates. Expand new decision snapshots to cover trustworthy timestamped observations, all field events and versions, and preserve a distinct reconstructed historical fixture suite. Current regulation verification, full historical regressions, legal unseen-team suite, all migration/persistence checks, controlled performance (<8 s goal) and standalone app remain pending. Keep draft, no merge.
