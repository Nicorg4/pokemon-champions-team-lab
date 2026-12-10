# M16–M18 — independent experimental native runtime (2026-12-10)

## Product boundary

The native workspace is now an end-to-end recommendation candidate.
No legacy HTML, legacy kernel, Node bundle, private M-D projection pack
or upstream simulator is needed during normal operation. Compile the
secondary catalog in a separate trusted checkout once, and regenerate
when its schema/effect metadata changes. Runtime uses data-only catalog
ports plus browser modules and a Python loopback server.

The pinned secondary source is
https://github.com/smogon/pokemon-showdown/tree/dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24 .
M-D is the target regulation; official eligibility and effects are not
independently certified. Catalog hash checks protect integrity, not
authenticity. Upstream dependency security findings remain unresolved;
do not expose the upstream server or run it with sensitive data.

## Launch locally

Follow [M15 source setup](m15-native-catalog.md) in an isolated development
checkout, then from the Team Lab repository root:

    node scripts/showdown-source.mjs catalog private/showdown-source private/catalog/showdown-md.json
    python scripts/data_workspace.py --catalog private/catalog/showdown-md.json --catalog-sha256 PRINTED_SHA256 --native-journal private/native.sqlite3

Use the compiler's printed SHA-256, not a hash copied from CI. Open the
printed 127.0.0.1 URL. To copy builds and inspect old history, optionally
provide a backup as the first positional argument. That backup is never
rewritten. The native SQLite journal is optional and separate from legacy
journals; do not use the same file. It is private-permission local storage,
not encrypted storage. Draft files, catalogs and snapshots stay private.

1. Build/import six members, audit the projected source rules, and select
   six rivals (optionally provide a complete rival draft, not automatically
   treated as revealed information).
2. Run Analyze nativo. Inspect all available quartet rankings, lead
   recommendations and conditioned T1 reads, including excluded hypotheses
   and supported/unsupported moves. No lead probability is asserted.
3. Save preview before reveal if journaling. Lock actual bring, lead and
   initial Mega and reveal two opposing slots. Adapt and inspect primary/
   alternative actions and worst resolved branch. The preview stays intact.
4. Record reveal and feedback explicitly. After a recorded reveal the UI
   must not permit a different reveal to be used for feedback.
5. Export the native analysis or stored journal session. Replay output with:

    node scripts/replay_native.mjs private/catalog/showdown-md.json private/analysis.json

Replay recomputes preview and reveal using recorded inputs and settings and
compares semantic snapshots, excluding operational cache metrics. Run on
the exact code checkout that generated the record for reproducibility.
Schema revision is not a full code fingerprint. CLI does not authenticate
the journal hash chain; journal reads check that separately. A replay pass
does not certify original tactical quality.

## Mechanics and search

- Capability data derived from build and canonical move-effect metadata;
  unsupported moves remain excluded and disclosed. Species numbers in
  Commander represent game mechanics, not team-specific strategic shortcuts.
- Ordered T1 branch simulation uses resolved entry events, speed/priority,
  denial, HP, supported boosts, terrain/weather, screens, redirection,
  protection, choice lock and partial ability/item effects. Feint clears
  Protect and side guards after a successful applicable hit, not Psychic
  Terrain or ability priority blocks.
- Fifteen opposing pairs, two deterministic synthetic stat profiles per pair
  and separate possible Mega hypotheses. No empirical usage probabilities.
  Unknown item is not applied in base hypotheses, and source move pools do
  not establish joint legal or probable sets. A supplied complete rival
  draft replaces stress profiles, not observed evidence.
- Fifteen own pairs, with no or one initial Mega; bounded joint plans
  (default 10 own, 5 rival, 14 group). Same own action across hidden
  hypotheses of a visible pair; plans may differ after a visible reveal.
  Score is material and discounted next-turn pressure, not win probability.
  Rank coverage first, then lower quartile, then mean/reserve coverage.
  Reserve fresh-entry coverage is a diagnostic, not simulated switching.
- Browser worker allows Analyze cancellation and input invalidation.
  Stale live results are invalidated by selection edits before journal save.
- Journal stores client-reported preview, reveal and feedback with server
  time and chained hashes. Exact prior build/catalog/season/regulation
  feedback only; separate Selection, Lead and Turn attribution; W/L
  secondary. The evidence view is read-only; ranking does not learn.

## Verified checkpoints

Public CI and pinned-source workflow logs:
- M16.6, 7cb7231: runs 48633925652 / 48633925694. Native default Analyze
  2.362 s, Live 6 ms, 15/15 quartets, 45 hypotheses, 38,120 branches, 97.78%
  coverage averaged over visible pairs (not probability of win).
- M17.2, 8e1bcb5: run 48634617834. 177 Node, 89 Python tests; three actual
  Chromium loopback flows, no page errors. Native Analyze, save preview,
  reveal, feedback, exports and cancel all exercised.
- M18, d8056f5: runs 48636141782 / 48636141847. 178 Node, 89 Python tests;
  three real Chromium flows, zero page errors. Actual secondary source
  comparisons: 59,400 stat calculations, 10 damage scenarios / 160 rolls,
  10 speeds, five deterministic complete T1 comparisons (Fake Out denial,
  Feint vs Protect and both side guards, Tailwind plus setup). All passed.
  10 source-validated authored roster variants, 5 previews each, no own
  history, 50/50 passed structural and reveal invariants. Reduced search
  bounds 4/3/6; 551,082 branches, minimum average hypothesis coverage
  97.78%, Analyze 729–1296 ms and Live 1–9 ms on CI. Default single
  source fixture on this run 2360 ms / 6 ms. These are bounded diagnostic
  workloads, not a general latency, semantic or tactical quality guarantee.

Reproduce source gates in the trusted isolated checkout:

    node scripts/check_native_decision_source.mjs private/showdown-source
    node scripts/check_native_mechanics_source.mjs private/showdown-source
    node scripts/check_native_cold_start.mjs private/showdown-source

Public unit and browser tests are in .github/workflows/ci.yml.

## Remaining release blockers

NOT VERIFIED: exact current private backup import and migrations;
historical full-engine semantics; official game legality and complete
effect coverage; actual Aegis/current teams; tactical quality and
calibration; full default cold-start performance suite; active learning.
T1 assumes landed hits and ignores random secondary effects, random crits,
many abilities/items and all switches, pivots, replacements and full T2+
search. Opponent stress profiles are intentionally not usage estimates.
Not all entry orders are explored. The native result is partial even
when structurally valid. A complete replacement or stable release is not
claimed. Main and the legacy default path are unchanged.
