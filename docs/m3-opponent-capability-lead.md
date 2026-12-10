# M3.4–M3.5 — Effective opponent capability and lead search

## Source and scope

Re-read the attached technical handoff and checked both immutable reference SHA-256 values. The current local backup contains 336 logs and five teams. Both references remain unchanged. Previous public CI #118 succeeded.

The effective opponent profile is M4.2 plus M4.3, not the original M4 implementation. scripts/generate_opponent_analysis.py extracts the effective confidence profile, compatibility mechanics view, pair motif (including M4.3 extension), quartet coherence and Bring matchup-fit function. It checks exact source hashes and unique extraction boundaries, removes the global M42 profile cache, injects dependencies, and takes the own roster explicitly for matchup fit. Both HTMLs generate the same 21,352-byte module, SHA-256 4a52819a46d4dd10f6e030849d1f1cbe6155c7b244d263f7f21bb9aa3ac3634b. Both generated files passed node --check. The generated scoring source remains local under private/ pending publication review.

The extraction still receives adaptiveKnowledgeFor, rivalKnowledgeBundle, m42RawMeta and observedOpponentSignals as ports. These legacy providers can read global history and intel; no full predictor temporal-isolation claim. Removing the profile cache is a transitional design, not a production performance optimization. No scoring weights changed.

src/engine/lead-search.mjs extracts the effective RR2.3 bestLead coordination, including every pair, fallback tag scoring, opening authority, wide-distribution safety, mode-risk adjustment, selected plan and runner-up. Tactical evaluation, learning, historical calibration and interaction providers remain injected. The legacy mutation of the opening audit and plan is preserved; callers must not assume returned port values are immutable.

## Actual verification

The initial broader opponent comparison exhausted the execution budget, so it is NOT VERIFIED. The completed bounded comparator checks one stored six-rival preview in two contexts (zero execution history and full history). Per context it compares all six rival profiles, mechanics and matchup fit; two pairs, one quartet, and one changed revealed-move profile with fresh legacy caches.

| Check | I5b | GK-01 |
| --- | ---: | ---: |
| Profiles | 14 | 14 |
| Mechanics | 12 | 12 |
| Pair motifs | 4 | 4 |
| Quartet coherence | 2 | 2 |
| Matchup fit | 12 | 12 |
| Total | 44 | 44 |
| Differences | 0 | 0 |
| Imported logs | 336 | 336 |
| Imported teams | 5 | 5 |
| Page errors | 0 | 0 |

The comparisons serialize Maps and Sets; function closures themselves are not compared. A separate lead comparator evaluates one base-mode quartet from a known team against the first stored complete preview, clearing execution history and relevant caches before each baseline/candidate execution. Both references passed the complete serialized selected result and runner-up comparison (six candidate pairs per execution), zero page errors. No full Selection/Analyze rerun in this milestone.

The synthetic Node check of the generated opponent module passed: legal-only Trick Room confidence .08, direct revelation 1, raw-meta move .58, repeated observed evidence stronger than .58 in the supplied example, changed revealed moves reflected and a positive Tailwind motif with a damaging partner. These are legacy heuristic confidences, not calibrated probabilities. Two new public Node tests passed for lead search (six pairs, mode and safety adjustments, runner-up, fallback and empty inputs). All six published code/test/comparator blob hashes match the exact executed files. CI #126 succeeded on b710b23fac6cb88a37d732fd40922af48d6add76.

90 new differential checks (88 opponent components + 2 complete selected lead/runner-up outputs); 54 public tests including two added here. Historical cumulative sampled comparisons per prior project documentation: 480,812, not simulated battles. The Node generated-source check is separate, local-only.

## Reproduce locally

Use exact trusted local artifacts; do not publish the backup or generated private source. Requires Python Playwright and Chromium. Use a hard external timeout.

    python scripts/generate_opponent_analysis.py <trusted-html> private/generated/opponent.mjs
    node --check private/generated/opponent.mjs
    node scripts/check_generated_opponent.mjs private/generated/opponent.mjs
    node --test tests/lead-search.test.mjs
    timeout -k 1s 60s python scripts/compare_opponent_analysis.py <trusted-html> <local-backup>
    timeout -k 1s 60s python scripts/compare_lead_search.py <trusted-html> <local-backup>

Repeat for each reference. An incomplete or timed-out comparison is NOT VERIFIED.

## Next and limitations

Compose the extracted opponent scoring with preview aggregation and bounded evidence, then remove unbounded history reads from knowledge ports; isolate opening evaluation and own Selection orchestration. The initial broader comparator timed out because of workload; no broader coverage or speed claim. No complete Analyze, Live T1, historical replay suite, actual legal unseen-team suite, migration/metadata or persistence certification, current regulation research or new controlled performance measurement this session. Previous cache candidates remain experimental. Engine 52 / Schema 36 and original data untouched. Public app not standalone executable; no merge.
