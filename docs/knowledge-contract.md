# Game Knowledge extraction boundary (proposed)

Status: design contract, not an implemented catalog.

## Legacy dependency findings

- speciesKnowledgeFor combines GAME_SPECIES_KNOWLEDGE, RIVAL_SPECIES_CANONICAL, aliases, base-form fallback and two subsequent wrappers. Effective stats, type and ability precedence must be characterized before extracting.
- calculateOwnBattleStats prefers OWN_BASE_STATS overrides before the general species catalog. Preserve this precedence in the parity phase; audit discrepancies separately.
- legalMovesForSpecies searches RIVAL_LEGAL_MOVESETS via speciesKnowledgeKeys. Missing entries currently return null; a partial list is not proof that an unlisted move is illegal.
- rivalKnowledgeBundle combines canonical data, observed historical facts, meta priors and mechanic descriptions. It is not a pure catalog reader.
- moveKnowledge has an operation-scoped lookup cache. Preserve first normalized-key match behavior, including alias collisions, when building the new index.
- parseStatPoints and vStatRead serve distinct purposes. The former normalizes allocations; the latter checks duplicates, per-stat caps and total caps. Do not conflate parse validity with legality.

## Proposed ports

- Species lookup: stable species/form identity, exact or approximate base stats, typing, abilities, provenance; explicitly represent missing or ambiguous facts.
- Mechanics lookup: move, ability, item metadata independent of competitive availability.
- Regulation lookup: legal / illegal / unknown for a selected regulation, with source, effective date and coverage completeness.
- Capability coverage: modeled / partial / unsupported / unknown per mechanic; not inferred from legality.
- Battle context: game version, regulation, season, knowledge revision and decision timestamp; observation evidence supplied separately from immutable catalogs.

The engine should not read browser globals or personal logs through a catalog port. Historical facts must retain their timestamps and build versions. Unknown or partial data must remain explicit rather than being promoted to verified legal or supported.

## Extraction order

1. Export only locally from exact reference HTML; compare normalized names, forms, aliases and effective outputs against both references.
2. Inventory source provenance and redistribution terms before publishing third-party datasets. Publish synthetic fixtures and contracts first.
3. Add a pure resolver accepting injected catalogs; preserve legacy lookup precedence in the first extraction.
4. Compare the complete effective catalog, including alias collisions, missing entries and base-form fallback.
5. Update regulation and mechanic coverage in separate commits. Never mark a partial delta as a complete regulation update.
6. Migrate build and capability analysis to the explicit ports; compare decisions before replacing any legacy scoring.

No current regulation legality or complete data coverage is asserted by this design.
