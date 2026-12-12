# Architecture and migration

Goal: any legal doubles team with six complete builds and no own match history can obtain Bring 4, lead, primary/alternate T1, and a coherent adaptation after the opponent lead is revealed.

## Target boundaries

- Domain: typed builds, species/form IDs, actions, battle state and evidence.
- Knowledge: versioned catalogs and regulation-specific legality. Known, legal and simulated are distinct.
- Engine: capabilities -> team modes -> opponent hypotheses -> matchup -> selection -> lead -> joint tactics -> bounded forward simulation -> confidence.
- Application: explicit decision context and use cases.
- Persistence: versioned backup import/export, migrations, historical snapshots.
- UI: local-first presentation; no backend or account requirement.

The core must eventually run in Node without DOM, localStorage or UI globals. TypeScript, React, Vite, Vitest and Playwright are target tools, not installed dependencies yet.

## ADR-001: preserve behavior during extraction

1. Characterize the unchanged legacy implementation using local inputs and synthetic fixtures.
2. Extract catalogs and compare every normalized entry.
3. Extract pure functions first, then pass explicit context into stateful decision paths.
4. Compare recommendations, ranks, legal actions, uncertainty and performance against legacy under identical evidence.
5. Change strategy separately, with evidence and regression tests.
6. Modernize the UI last; preserve import/export and local use.

Do not use species/team names as strategic shortcuts. Species-specific mechanics belong in data or reusable mechanical handlers. Revealed facts > repeated observed logs > current meta prior > curated legal possibilities > typing fallback. Never use information from after the decision in a replay. Selection learns mainly from SelectionWorked, lead from LeadWorked, tactics from TurnWorked plus adherence; W/L is secondary. Cold-start must dampen transferred confidence.

## Release gate

Syntax, real Chromium boot, readiness, full local backup import, migrations, immutable historical metadata, zero unexpected runtime errors, Analyze, Live T1, historical and cold-start suites. Heavy Analyze target: ideally under 8 seconds on a documented environment. Timeouts and unavailable checks are NOT VERIFIED. No release freeze until these checks are satisfied.
