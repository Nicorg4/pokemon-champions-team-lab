# Pokémon Champions Team Lab

Competitive doubles team analysis, battle simulation and explainable tactical recommendations.

**Status: repository bootstrap / experimental.** The public repository does not yet contain a runnable game engine. The existing standalone implementation is being migrated incrementally, with behavior preservation and regression tests before strategic changes.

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

## Contributing

Develop on a branch; keep knowledge updates, behavior changes and refactors separate. Explain the evidence, invariant, before/after behavior and verification limits in each pull request. Do not upload personal backups or raw logs. Only reviewed synthetic fixtures and approved third-party data may be committed.

This is an unofficial fan project, not affiliated with Nintendo, The Pokémon Company or Game Freak. Pokémon names and related intellectual property belong to their respective owners. Redistribution of third-party datasets and assets is subject to their respective terms; a project-wide license has not yet been selected.
