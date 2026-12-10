# M-D source baseline (research, not imported knowledge)

Checked 2026-12-10. Current official context:
- Regulation M-D: https://champions-news.pokemon-home.com/en/page/878.html (2026-12-02 02:00 UTC through 2027-03-03 01:59 UTC).
- Season M-9: https://champions-news.pokemon-home.com/en/page/884.html (through 2027-01-06 01:59 UTC).
- Official roster: https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf/en/pokemon.html — full species list was not retrievable as text in this research environment. Do not infer complete legality from this.
- Official regulation confirms distinct held items, one Mega Evolution per battle, the Battle Bond Greninja change, and additional Mega families Latias, Latios, Heatran and Tatsugiri.

## Secondary, reproducible source

Inspected actual files using the GitHub connector, from the public smogon/pokemon-showdown revision:
https://github.com/smogon/pokemon-showdown/tree/dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24

The config contains [Gen 9 Champions] VGC 2026 Reg M-D using mod champions. This is simulator data, not an official game database. Upstream LICENSE is MIT (2011–2026 Guangcong Luo and contributors); preserve applicable notices if redistributing upstream material, and review game IP separately. No upstream data files copied into this repository.

| Path | Git blob SHA-1 |
| --- | --- |
| LICENSE | 118e1fe24a70c2c458983920662d53aa431bacfb |
| config/formats.ts | 4bc6c75b4363c2b953d14f71043c5d8d62e3e71a |
| data/pokedex.ts | 1bc65480258bab3ac42c02fde1a487feebc44dc0 |
| data/moves.ts | dbcab2f1ef6d02bee371d669c858410693e734dd |
| data/items.ts | 732304ba0e92dd2f6a9d88ec6fb6492bf9cb0491 |
| data/abilities.ts | cb10a380cde63579518861cc617318ca3db8e294 |
| data/mods/champions/formats-data.ts | 9156ec4fcac6e6237a1fb16d2e83931e72639796 |
| data/mods/champions/learnsets.ts | 2e3d32a85f40862da2d0afeac7b0be7b7e8cc0bc |
| data/mods/champions/moves.ts | 51c0f519a44c73a44828a8817bc41bcfadaa58f1 |
| data/mods/champions/items.ts | b3bdbfa188c3758ce73d5869b30631ce7b1de185 |
| data/mods/champions/abilities.ts | 4ae559e5dbb2f6b75b1eb48020341714f7f608de |
| data/mods/champions/scripts.ts | dde6659d3d8bde68d5c92935bbf3828a283e3c4b |

No champions-specific pokedex.ts exists at that revision (404); use base species data with the mod and format rules. Direct raw-source download into the test container was unavailable. The connector provided source for inspection, not a local checkout for running the upstream validator. A static inspection is not equivalent to Showdown's effective ruleset/learnset inheritance or an in-game validator. The full compile/import is NOT VERIFIED and not implemented.

## Local coverage gaps

A current secondary additions list (https://dexdb.net/) identifies 23 additional species families: Grumpig, Flygon, Zangoose, Seviper, Kecleon, Regirock, Regice, Registeel, Latias, Latios, Porygon-Z, Heatran, Regigigas, Cryogonal, Cobalion, Terrakion, Virizion, Regieleki, Regidrago, Grafaiai, Flamigo, Dondozo and Tatsugiri. Treat this as a gap-investigation list, not a complete official roster.

Actual GK-01 catalog queries recognized 22 of these bare names; Tatsugiri resolves by its three explicit form names. None of these 23 families has exact stats, abilities or a local learnset available for the queried base identities/forms. New Mega identities similarly lack exact stats/abilities. The catalog's overall 1254 recognized non-Mega names and 232 names with exact stats/abilities are not counts of eligible M-D species.

Example future compiler obligations:
- National Dex species number, canonical form ID, base species and explicit battle-only / required item metadata; do not treat different regional forms as different species for Species Clause.
- Resolve form inheritance and Mega prerequisites; e.g. Tatsugiri's three forms and corresponding Mega forms, and Greninja-Bond vs Greninja-Ash, are distinct identities with different availability.
- Merge mod overrides only after verifying the exact source revision, including move power, accuracy, ability changes and availability; legal move does not imply supported effect or probable opponent action.
- Keep source-specific facts, availability, legality verdict and engine coverage separate. Unknown remains unknown. Version and hash the generated snapshot, diff against the baseline and run regression suites before activating it.
- Preserve prior reference bundles and snapshots; no retroactive changes to historical decisions.

## Differential arithmetic

The upstream Champions statModify implementation uses base + SP + 75 for HP, base + SP + 20 otherwise before the nature multiplier at standard level 50. scripts/check_builder_stats.py compares the actual trusted kernel to the equivalent integer expression over base stats 1..255, SP 0..32, all 25 local natures, all six stats. 1,262,250 comparisons per reference; both I5b and GK-01 zero differences. This checks arithmetic (using the local nature mapping), not correctness of every upstream species' data or the full build legality.

The six freshly authored rain-fixture species, selected abilities, 36 base stats and 24 learnset entries were cross-checked against this pinned upstream species, formats and Champions learnset source, with no discrepancy in those fields. Separate local validation checked item uniqueness and recognized items. This still does not establish official complete build legality or exact simulation of every move.
