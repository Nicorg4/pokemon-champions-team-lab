# M26 — Competitive Trial 0.1.0-rc.1 verification

## Tested candidate

- Code commit: `6a8281e42e04484dd31b1998404924afcbf68e7b`.
- Product label: 0.1.0-rc.1, policy native-decision-m23-v1.
- Public CI [48692771638](https://github.com/Nicorg4/pokemon-champions-team-lab/actions/runs/48692771638): PASS, 214 Node and 113 Python tests, four prior Chromium flows.
- Pinned source CI [48692599268](https://github.com/Nicorg4/pokemon-champions-team-lab/actions/runs/48692599268)
  on the same runtime before adding the package test: PASS, 50 bounded M16
  previews, three full M23 teams, six reveals, parallel semantic parity.
  Two-worker previews 9.137 / 8.020 / 3.051 s, not consistently below 8 s.
- Clean package CI [48692771651](https://github.com/Nicorg4/pokemon-champions-team-lab/actions/runs/48692771651): PASS.
  Artifact ID 16477482154, source-only inner ZIP, 168 source files,
  SHA-256 dadc64ccbcac1c661e1e587755a5ab148295f54fb0a8c8688d234e490362eddd.
  Artifact retention seven days. No game catalog, private inputs, backups,
  databases, upstream dependencies or untracked files included.
  Manifest integrity is not a digital signature. Source-only packaging
  does not grant a new software/data license.

The package is extracted into a new directory in CI. Actual
`prepare_trial.py --build-catalog --accept-upstream-risk --catalog-only`
runs a fresh pinned upstream fetch, dependency installation (scripts
disabled), build, source controls and inert JSON compilation. Then
the local setup adopts that catalog and an authored synthetic backup.
No real user data is involved. Actual compiled catalog hash in this run:
a4ad2270c155542f87e84b88f4ad6339ada165cb40f793d2a3287df097069448.
Use the hash from YOUR build; this is not a universal expected hash.

The clean real-catalog Chromium flow imported the authored six-member
team with two Mega candidates, verified draft equality, saved revision,
pasted six unknown rival identities, ran M23 with two workers, saved
preview before reveal, adapted and recorded Live, stopped/restarted,
recovered pending feedback, exported the evidence and replayed both
snapshots exactly. All source bytes preserved. No page, console or HTTP
errors. Preview 228,806 branches, coverage 97.78%, 13.176 s measured
end-to-end in Chromium, Live 1.945 s, 100% covered live hypotheses.
This is structural/reproducibility evidence under the secondary
simulator model, not actual game performance or win-rate evidence.

## Private conversion and audit boundary

The local copy of native_legacy_bridge.py was verified with
`git hash-object` against the exact repository blob
d8f14189c3093deed47c43b6039e80a0cc056b33, then executed against the
available older Engine 51 / Schema 36 backup: 332 logs, five teams,
30 builds converted, all with 66 SP, source bytes unchanged.
The existing private Aegis draft matched all six converted builds
and team name exactly, with two explicit Mega candidates.
No private data, identity list or battle record added to the repository.

Actual pinned catalog bytes are still unavailable in the local
private analysis environment (network DNS blocked). Aegis catalog audit
and actual current-build M16/M23 comparison are NOT VERIFIED.
The new local `trial.py audit --team TEAM_KEY` and `--draft PATH`
commands are ready and tested with actual catalog on public authored
controls; they report projected legality and effect coverage separately.
No automatic changes, upstream execution or learning. See the guide.

## Current regulation context

Official Regulation M-D announcement updated December 2:
https://champions-news.pokemon-home.com/en/page/878.html
Official Season M-9:
https://champions-news.pokemon-home.com/en/page/884.html
Official December 2 maintenance/balance notice:
https://champions-news.pokemon-home.com/en/page/882.html
These remain the regulation/season context at the checkpoint.
The secondary source projection is NOT a complete official legality
or mechanics verification. No tactical scoring change in M26.

## Release disposition

First source-only experimental candidate is usable for controlled local
competitive trials once its actual team is reviewed. Main unchanged.
Not stable, not full legacy parity, not superior-accuracy certification.
Remaining: actual Aegis and current Engine 52/HTML historical suite,
official/legal and effect coverage, real player feedback, performance
on actual hardware, full observable-state T2+, active learning gates,
security/license review, native Windows support.
