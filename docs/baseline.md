# Legacy baseline registry

The reference implementation is a standalone HTML application. It is a development baseline, not a certified release.

| Artifact | Original filename | SHA-256 |
| --- | --- | --- |
| I5b | pokemon_champions_team_lab_engine52_rr25dev_i5b_aegis.html | dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d |
| GK-01 candidate | pokemon_champions_team_lab_engine52_i5b_gk01_partial.html | acf4e8d9fe65df6379781d433e89a3c2e2b824f7e54911fb6d4bfa1f39b4774e |

Engine 52; schema 36; release RR2.5 Dev I5b; tactical engine board-m12-generalist-i5b. Original knowledge MC-2026-09-11; GK-01 is a partial balance update, not complete M-D coverage.

## Publication gate

Keep the exact original artifacts locally under `private/legacy/`. Do not commit them yet: the HTML contains historical match-ID-specific migration branches and third-party knowledge catalogs with unresolved redistribution provenance. The full backup, handoff containing historical IDs, raw reports and player notes are also excluded. Preserve originals unchanged; any future public edition must be separately identified.

## Validation status

Previous development notes report successful syntax, Chromium boot and backup-import smoke checks, but Analyze timed out and full historical/cold-start suites remain unverified. These are historical observations, not CI results of this repository. Never count a timeout as a pass.

For the public migration, characterize behavior against the private baseline locally. Publish only synthetic fixtures and approved source code/data. A hash alone does not make a baseline available or executable.

## I5b re-acquisition (2026-12-11)

The user supplied the exact original HTML again. Direct byte inspection confirmed the registered I5b SHA-256 above (1,854,551 bytes), Engine 52, Schema 36, RR2.5 Dev I5b, and tactical ID board-m12-generalist-i5b. Both inline scripts independently passed `node --check`. The HTML initializes an empty team dictionary and empty log list; the separate backup is still needed for actual builds/history. Browser navigation in the current chat sandbox was blocked by administrator policy (`ERR_BLOCKED_BY_ADMINISTRATOR`), so fresh Chromium boot is NOT VERIFIED. No original bytes were published; unresolved historical identifiers and third-party catalog provenance remain the publication gate. See [UI reference](legacy-ui-reference.md) for source-inspected requirements and [legacy README](../legacy/README.md) for local storage.
