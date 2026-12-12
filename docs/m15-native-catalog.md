# M15.1 — Native pinned secondary catalogue source

The next autonomy step uses the actual pinned Pokémon Showdown Dex and
TeamValidator rather than attempting to extract a catalogue from private
HTML. Source: https://github.com/smogon/pokemon-showdown/tree/dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24
(see M9 source baseline for official and secondary context). The pinned
format is Gen 9 Champions VGC 2026 Reg M-D. This is a secondary simulator
source, not the official game or independent current legality certification.
The compiler uses the effective Champions mod and source species-rule
checks, explicit identity/form/stone mappings and full source move pools.
It does not infer usage, implement effects, or certify move combinations
from a move pool. Team validation invokes the pinned upstream validator
on detached sets with explicit 0..32 Stat Points and a 66 total cap, plus
our strict identity, four-move, held-item and explicit Mega checks.
A pass means source validation only.

## Reproduce locally

Use a clean trusted upstream checkout of the exact commit under private/;
Node 22.18+ and npm. This does not launch the upstream server.

    git clone https://github.com/smogon/pokemon-showdown.git private/showdown-source
    git -C private/showdown-source checkout dd7a835cdc34cc02cbbfbc5c2e5dd6e21179ed24
    cd private/showdown-source
    npm ci --omit=dev --ignore-scripts
    node build
    cd ../..
    node scripts/check_showdown_catalog.mjs private/showdown-source
    node scripts/showdown-source.mjs catalog private/showdown-source private/catalog/showdown-md.json
    node scripts/showdown-source.mjs validate private/showdown-source private/draft.json

Compiler checks Git HEAD, clean tracked source and 12 known source blobs.
Provenance includes the upstream MIT notice and two built entry module
hashes; this is not a signature or proof of an arbitrary prebuilt dist.
Use only trusted freshly built upstream code. Generated catalogues and
upstream checkout remain under private/, not committed or uploaded as
public artifacts. Separate CI job builds upstream and runs a synthetic
team validation and rejection controls; runtime and data-source
verification distinct from official legality or Team Lab ranking.

Initial real source CI compiled successfully and reached upstream validation; the positive fixture incorrectly contained Clear Amulet, which the pinned Champions item override marks Past. Replaced the fixture item with Rocky Helmet and added Clear Amulet as an explicit negative test. The initial upstream npm audit reported 21 findings (2 low, 6 moderate, 11 high, 2 critical); this is not a security-reviewed dependency. Do not run the upstream server or use this checkout on sensitive data. Reduce dependency surface before integrating as a product runtime; local build commands are for trusted isolated development only.

## Verified source checkpoint (2026-12-10)

Pinned upstream catalog workflow run 48528563927, commit 99b3496: PASS.
Real upstream checkout, compilation, effective Dex and TeamValidator,
1 accepted synthetic team and 7 rejection controls. Catalog generated
privately: 1,380 species/form entries, 398 source-unflagged entries,
295 source-selectable entries, 398 entries with source move pools,
951 moves, 584 items, 318 abilities. Raw totals include entries that
are not available in M-D. Official legality remains unknown. No legacy
kernel executed. Public domain and tools-browser workflow also passed.
The catalog is not yet a consumer of the default tactical engine or UI.
