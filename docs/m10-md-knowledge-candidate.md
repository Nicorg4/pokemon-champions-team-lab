# M10 — Partial M-D knowledge candidate, rules and new-species validation

## Status and sources

Engine 52 / Schema 36 unchanged. The exact I5b and GK-01 HTMLs and the attached 336-log, five-team backup still match their registered SHA-256 hashes. The older handoff is superseded by these actual files. Prior M9 CI #273 passed on 9c8e61c. No changes to the existing application, default engine, strategy weights, historical evidence or cache implementation.

The separate version MD-2026-12-02-PS-dd7a835-candidate2 is validation/replay-only, and requires the exact GK-01 base reference. No production activation. M-D and M-9 checked on 2026-12-10:
- https://champions-news.pokemon-home.com/en/page/878.html (regulation)
- https://champions-news.pokemon-home.com/en/page/884.html (season)
- https://champions-news.pokemon-home.com/en/page/882.html (balance)
- https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf/en/item.html (complete item text: 178 names)

Official species roster page still returned only the title in text retrieval. The prior source baseline documents the pinned Showdown revision dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24 and blob hashes. Used the actual connector-read source fields, not a full simulator checkout/validator. The source projection consists of seven compact text files: species, identity groups, Mega mappings, battle-only mappings, move-name dictionary, encoded direct learnsets and official item names. Transferred source-derived compact rows were checked with their extraction checksums and are now pinned by SHA-256 in scripts/md_catalog.py. The official items were transcribed separately from the official page. A local downloadable projection package is supplied separately with source provenance, MIT notice and synthetic authored example. No full third-party catalog or user backup was published to the repository.

This is not a complete official availability determination. Some direct learnsets differ in length from other current secondary listings (e.g. Seviper, Kecleon, Registeel, Terrakion, Grafaiai, Tatsugiri). Form inheritance in the candidate is explicit and labeled, not a proof of every inherited move's legality. No observed/meta evidence is manufactured from learnsets. The 381 explicit unflagged source identities include Mega and battle-only forms, and represent 254 National Dex groups, not 381 playable roster slots.

## Data overlay and rules

scripts/md_catalog.py verifies the seven input hashes, base bundle reference, expected counts, source identity uniqueness and type consistency. The overlay supplies 32 exact-source stat/type/ability/weight records, 192 base stats, 52 ability entries and 44 materialized learnsets (36 direct source sets used as input, 2,029 move entries and 364 distinct move names; some materialized records inherit the explicit parent). It fills all 34 official species/move additions, including the 12 not present in the earlier partial patch. It does not replace all existing species, all learnsets or the entire move and ability databases. The five accuracy changes and other data already in GK-01 are retained; Flash Fire/Stalwart effect changes are not newly simulated. Four new Mega Stones become known to the existing generic Mega-item model. The other official items are used for availability validation only, not granted unimplemented effects.

The independent rules layer checks known National Dex duplicates across forms, known battle-only forms as team/preview slots, explicit Mega/base/stone combinations from 88 mappings and official item-list absence. Unknown source identities or missing move evidence are reported as unknown, not automatically illegal. Different source ID naming is handled by explicit identity translation, not species-specific battle strategy. A recognized model item is not the same thing as an officially available item. Conversely Sharp Beak is officially listed but not modeled locally; only 66 of 178 listed items were recognized by the current candidate item model in the coverage query. Scolipite is spelled the same way in the actual official and pinned secondary source; an initial suspected spelling discrepancy was not confirmed and the incorrect diagnostic expectation was corrected.

Own candidate builds must pass the existing local builder audit, the independent rules and the explicitly enumerated unsupported-effect coverage guard. Ten move effects, eleven ability effects and five item effects are on that guard; this is not an exhaustive proof that all other effects work. Existing partial-effect warnings remain visible. The 32 new identities have no invented observations or curated usage priors. The preview guard rejects known duplicate species and battle-only inputs before saving a decision. Possible unmodeled base rival abilities are reported separately from actual/probable abilities; rival simulation may still be incomplete.

scripts/md_candidate.py creates a candidate session using the existing audited/fast cache adapters. The input captures the new knowledge version, compiled facts hash, actual transformed kernel and bridge hashes and runner hash. Its journal purpose is validation or replay only. The old browser and standard Node paths are unchanged. Replay re-executes the same catalog/runtime, verifies complete preview inputs, outputs, live and mechanic/cache counts (excluding helper timing), and writes a new non-learning journal. It cannot replay a different version as though it were the original.

## Actual verification

Four new public unit tests passed locally (44 Python total; existing 64 Node retained). All local Python scripts compile; relevant Node sources and the transformed kernel pass node --check. The four published source/test blobs match their locally executed bytes. Public CI #279 passed on e8436f7.

scripts/check_md_candidate.py executed the real kernel with the exact data projection: 192 stats, 52 ability entries, 44 learnsets, 34 official additions and 32 identities with no meta or observed history; 11 negative rule checks passed (form/species duplicates, Mega mismatches, stone without form, battle-only and official item absence), plus positive and unknown/coverage checks. Verified the four new stones and Meowstic female mapping. A separate actual candidate session with Rotom Wash and Rotom Heat in the same opposing preview was rejected before creating any journal event. This worker rejection is not yet surfaced as a user-friendly error in the application.

Six complete final candidate2 sessions, three audit/cached pairs, with all 15 quartet rows, metadata, effective inputs, Live T1 and forward/risk/joint counts identical within each pair. All final processes exited 0 and decision records verified. 100,604,144 normalization hits and 24,960 tactical memo hits recomputed in audit (call checks, not independent battles).

| Case | Audit Analyze s | Cached Analyze s | Modes | Forward modes |
| --- | ---: | ---: | ---: | ---: |
| Existing Aegis GK-01 control preview | 50.156 | 6.642 | 21 | 9 |
| New authored M-D team vs new species | 31.100 | 4.150 | 15 | 15 |
| New authored M-D team vs TR/sun | 32.887 | 5.406 | 15 | 15 |

Aegis candidate2 full preview, live and core mechanics counts exactly match the prior saved M6 GK-01 uncached control with the same inputs; metadata intentionally differs in knowledge revision and coverage. This is one unaffected-matchup control, not proof that all old matchups are unchanged. New-species cases are audit/cached comparisons within the new catalog, not parity against a legacy catalog lacking their exact stats. Single observations, no repeated statistical benchmark.

New team authored from scratch: Latias (Mega Latias), Flygon, Grafaiai, Regirock, Cryogonal, Flamigo; 66 SP each, 24 moves found in the candidate's materialized learnsets, six different items, no manual rules or history. Local candidateReady true, no independent rules errors/unknown/explicit coverage blocks. Still carries legacy availability/coverage warnings. Initially Sharp Beak was not recognized by the model; used Sitrus Berry instead, without pretending the missing item effect is implemented. This is a structural test team, not a certified competitive team or complete current legality validation.

Against the new-species preview, metadata reports possible Commander on Tatsugiri, Transistor on Regieleki and Costar on Flamigo as unmodeled. The session completes but this limits its tactical correctness; no fabricated certainty about the rivals' actual abilities. The exact candidate2 decision was replayed from its journal into a new journal, 15 rows and Live T1 identical, 3.871s Analyze. No historical private log fed into learning.

## Reproduce locally

Extract the separately supplied seven verified text files into private/md. The package includes the synthetic authored-example.json and README with sources and upstream notice. Requires existing verified GK-01 bundle generated via scripts/build_node_bundle.py, Linux, Python 3 and Node 22.

    python scripts/check_md_candidate.py private/node-gk01-bundle.json private/md
    python scripts/md_candidate.py private/node-gk01-bundle.json private/md audit private/md/authored-example.json
    python scripts/md_candidate.py private/node-gk01-bundle.json private/md analyze private/md/authored-example.json private/md-test.sqlite3 --rivals Heatran Latios Dondozo "Tatsugiri Curly" Regieleki Flamigo --reveal Heatran Latios --cached
    python scripts/md_candidate.py private/node-gk01-bundle.json private/md replay private/md-test.sqlite3 SESSION_ID private/md-replay.sqlite3

Omit --cached to audit each memo hit. Use separate journals. The candidate is not activated in local_app.py, does not update the original HTML and does not write user backup data.

## Remaining gates

Full official roster, full current learnsets, missing item/ability/move effects, opponent priors specific to current M-D, correct rival simulation of Commander/Special Order and other effects, independent full legality checker and UI integration are incomplete. The old strategic regression suite, full migration/import/persistence and browser-server E2E were not rerun in M10; prior findings and limitations still stand. Learning remains shadow-only. The authored team and current performance samples validate structural generalization, not competitive correctness. Do not mark production stable, merge main or replace trusted references. Next gate: general mechanic coverage for new effects, fresh legal teams with more diverse modes, historical invariants and controlled integration into the local app.
