# M2.1–M2.3 — Capability, team modes and scoped profile reuse

## Reference and scope

Both legacy HTMLs match the SHA-256 values in baseline.md. No modifications to either original, backup, engine version or schema. Prior public CI #73 passed on 125bf5743ac2bd512d413edf33671297c83281e6.

scripts/generate_legacy_analysis.py verifies exact reference hashes and unique extraction boundaries before creating a local module under private/. It extracts effective own-form ability resolution, pre-V4 tag derivation including the V3 control wrapper, capability profile scoring and V5 decision tags, plus uncached V5 team mode analysis. Both references generate byte-identical output (41,933 bytes; SHA-256 3dd176a0405a6b38ffb71bb274fb465dc0ea74553bac2c9d8e5ae1a8debaa12f). Both generated files passed node --check. This is a transitional extraction, not yet a directly published source module. No catalog or personal backup is generated or uploaded. Keep it local until publication review.

The generated factories inject knowledge, damage metadata, type effectiveness, Mega ability fallback facts, and grounding. The team mode analyzer receives an explicit matchup profile and opponent speed summary rather than reading global state. Scoring formulas preserved. Legacy global capability and mode caches are deliberately excluded. This is the V5 mode subsystem, not the complete interaction graph, opponent model, Selection or tactical engine. Existing compatibility tags and heuristic role inference are preserved, not certified correct.

## M2.1/M2.2 — Characterization

The exact published generator, comparator and team-analysis module Git blob hashes match the locally executed files. Real offline Chromium boot and local full backup import on both references; 336 logs and five teams in each. Final comparator results:

| Comparison | I5b | GK-01 |
| --- | ---: | ---: |
| Complete capability profile | 720 | 720 |
| Decision tags | 720 | 720 |
| Uncached team mode output (legacy-compatible profile provider) | 80 | 80 |
| Scoped team mode output (fresh profiles) | 80 | 80 |
| Total | 1,600 | 1,600 |
| Differences | 0 | 0 |
| Page errors | 0 | 0 |

Profiles cover all 30 imported members, 11 mutations per member (tags, stats, items, nature, moves and ability), seven configured Mega-form cases, and the 353 historical preview entries with a synthetic Protect build. Each original capability profile is evaluated after clearing BUILD_CAPABILITY_CACHE. Team mode comparisons cover five known teams and all 15 quartets for each, in their base-mode member representation, using the same captured legacy matchup context. They compare serialized outputs, not battle decisions. The extra 80 scoped checks per reference intentionally repeat cases to test composition and do not increase distinct matchup count. These are not true legal cold-start teams or a complete regression suite.

## M2.3 — Reproduced profile-cache invalidation bug

The legacy v4CapabilitySignature omits mon.tags, although legacy tag derivation consumes it. For each imported member, compute a profile, add a synthetic custom tag to a copy of that build and evaluate again without clearing the cache; the warm result lacks the new tag. Clear the cache and the new tag appears. Reproduced on 30/30 members in each reference; the uncached generated implementation returns the changed tags in all these cases. This is confirmed stale profile metadata, not demonstrated ranking harm.

src/engine/team-analysis.mjs creates an operation-local Map keyed by member object and explicit form, recomputes profiles instead of trusting preattached profile objects, and shares them only during synchronous evaluation. Callers must keep input objects and dependencies stable during a call. The coordinator does not implement cross-operation caching, deep immutability or automatic invalidation of external legacy ports. Three public Node tests passed locally (reuse lifetime, separate build identities, explicit context); the real scoped mode comparisons above also passed.

## Node synthetic integration

scripts/check_generated_analysis.mjs verifies the generated source hash before loading it. Six synthetic builds, injected catalogs and simplified neutral effectiveness/grounding ports. PASS: Tailwind, Trick Room and Rain modes become eligible; removing Tailwind and adding a custom tag refreshes capabilities despite an old attached profile; opposing Trick Room lowers the Tailwind mode score. This executes the extracted profile, mode logic, knowledge facade and coordinator in Node with no browser or personal history. Synthetic species and abbreviated builds are not legal Champions teams. No production damage model or battle simulation is tested.

## Reproduce locally

Use only the trusted local references and keep the output under private/.

    python scripts/generate_legacy_analysis.py private/legacy/pokemon_champions_team_lab_engine52_rr25dev_i5b_aegis.html private/generated/analysis.mjs
    node --check private/generated/analysis.mjs
    node scripts/check_generated_analysis.mjs private/generated/analysis.mjs
    node --test tests/team-analysis.test.mjs
    timeout -k 2s 80s python scripts/compare_legacy_analysis.py <local-backup> <trusted-html>

Repeat the browser comparison for GK-01 separately. Exit timeout or incomplete execution = NOT VERIFIED. Public CI can run the coordinator unit tests and syntax checks; it cannot run private generated-reference tests without the local inputs.

## Remaining gates

3,200 new sampled comparisons, zero differences against uncached/explicit-context reference behavior. Cumulative 473,918 function comparisons, 33 public unit tests (three added; latest CI status tracked separately). No fresh Analyze, Live T1, historical replay, current M-D legality, persistence, metadata/migration parity or full cold-start suite; no new Analyze performance measurement. Previous opening-risk and pair-cache candidates remain experimental. No engine integration or public runnable battle app yet.

Next: use the local bridge as a differential reference to extract and publish reviewed pure scoring source, characterize the remaining team interaction graph (including RR2.5 portable interactions), then split opponent matchup and selection with explicit evidence. Establish replay fixtures and verify current knowledge coverage before any strategic changes or release freeze.
