# Pokémon Champions Team Lab

Competitive doubles team analysis, battle simulation and explainable tactical recommendations.

**Status: experimental local Node compatibility runtime.** The migration now runs recommendations and decision replay without a browser after generating a private, hash-verified bundle from an approved legacy reference. It still contains legacy mechanics and catalogs; the public repo alone does not contain the data or standalone clean engine required for execution.

## Product goal

Enter six legal builds and six opponents, even with zero own match history. Obtain Bring 4, lead, primary and alternative turn-one actions, and an adaptation after revealing the opposing lead. Predictions are hypotheses, not guarantees.

## Development

- [Architecture and migration](docs/architecture.md)
- [Baseline registry](docs/baseline.md)
- [Roadmap](docs/roadmap.md)
- [Testing policy](tests/README.md)
- [M1.2 mechanics and performance results](docs/m1-mechanics-performance.md)
- [Proposed knowledge contract](docs/knowledge-contract.md)
- [Local legacy setup](legacy/README.md)

The initial local inspector requires Python 3 and Node.js. It verifies exact reference hashes and parses the two embedded JavaScript scripts with Node.

```sh
python scripts/inspect_legacy.py private/legacy/pokemon_champions_team_lab_engine52_rr25dev_i5b_aegis.html --reference i5b
python scripts/inspect_legacy.py private/legacy/pokemon_champions_team_lab_engine52_i5b_gk01_partial.html --reference gk01
```

The extracted domain modules can be tested with Node 22: `node --test tests/*.test.mjs`. See the M1.2 results for the local differential and browser diagnostic commands.

Private artifacts are not distributed through this repository. A static check is not a battle regression, legality check or release certification.

## Local browser-free runtime (M6)

On Linux, with Python 3, Node 22, the exact trusted HTML and a local schema-36 backup:

```sh
python scripts/build_node_bundle.py private/legacy/reference.html private/engine.json
python scripts/node_runtime.py private/engine.json --timeout 150 analyze private/backup.json \
  --team TEAM_KEY --season SEASON_LABEL \
  --rivals RIVAL1 RIVAL2 RIVAL3 RIVAL4 RIVAL5 RIVAL6 \
  --reveal RIVAL1 RIVAL2 --out private/decision.json
python scripts/node_runtime.py private/engine.json replay private/decision.json
```

Replace placeholders with actual local values; quote multiword names. Omit reveal for preview only. The HTML is needed for bundle generation, not for each Analyze. Generated bundles and snapshots must remain private. This is a zero-execution-history runtime, not a current-legality validator or production release. The compatibility VM is not a security sandbox; only use verified source. See [M6 runtime and verification](docs/m6-node-runtime.md) for scope, exact comparisons and the separate experimental risk-cache probe.

## Contributing

Develop on a branch; keep knowledge updates, behavior changes and refactors separate. Explain the evidence, invariant, before/after behavior and verification limits in each pull request. Do not upload personal backups or raw logs. Only reviewed synthetic fixtures and approved third-party data may be committed.

This is an unofficial fan project, not affiliated with Nintendo, The Pokémon Company or Game Freak. Pokémon names and related intellectual property belong to their respective owners. Redistribution of third-party datasets and assets is subject to their respective terms; a project-wide license has not yet been selected.
