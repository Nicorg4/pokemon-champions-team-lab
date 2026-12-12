# I5b source-inspected UI reference

Recorded 2026-12-11. Source: exact user-supplied standalone HTML, SHA-256 matching [baseline registry](baseline.md). This document is a design and acceptance inventory, not an executable copy or a certification of behavior.

## Reference identity

- Engine 52 / schema 36 / RR2.5 Dev I5b / board-m12-generalist-i5b.
- Knowledge MC-2026-09-11; do not use this snapshot to certify current legality.
- 1,854,551 bytes, 35 style blocks, 2 inline scripts. Both scripts passed syntax checks.
- Empty initial teams/logs; actual builds and historical data come from separate JSON.

## Product floor

| Workspace | Source structure / behavior to recover | Native implementation target |
| --- | --- | --- |
| Global shell | Compact dark header, centered tabs, purple/cyan accents, backup access, separately activated views | Keep Battle / Log / Stats / Settings / Damage independent; no long combined landing page |
| Battle 1 | Team card strip with selection and performance metrics, 3×2 roster, art rail, type badges, ability/item/nature/SP, four move chips and Edit, Continue | Preserve explicit draft revisions; visible actions and readable roster at laptop viewport |
| Battle 2 | Six opponent cards, autocomplete, automatic read, grouped visible threats | Keep identity resolution explicit; label hypothetical information; never treat legal possibility as observed |
| Battle 3 | Top-three recommendation chooser, selected briefing, Bring 4 split Lead/Back, T1, alternative, Mega timing, dangers and reveal controls | Preserve decision snapshot and time boundary; don't invent probability or confidence absent from native engine |
| Log | Log match editor and separate history, filters, structured rival observations, live draft and timeline | Native append-only journal and legacy read-only records remain separate; recover pending feedback |
| Stats | Summary, Matches, Teams, Pokémon, Leads, Matchups tabs; rolling win rate, recent results, performance by rank, usage, matchup cards, engine feedback | Use explicit denominators, separate native/legacy sources and sample counts; no attribution from W/L alone |
| Settings | Recommendation mode, weights, advanced controls, archived teams, data/backup, knowledge and intelligence panels | Recover useful controls; never expose unsupported weights as active or enable unvalidated Learning |
| Damage | Attacker, Target, Battle conditions, Damage ranges | Use validated native damage and speed tools, with explicit assumptions |

## Presentation details

Source design uses deep navy background/panels, purple selected controls, cyan tactical highlights, colored types and move accents; compact header, 3-stage Battle stepper, card-based layout, modal editing, independently scrollable workspaces and responsive breakpoints. Original CSS has many layered overrides, including desktop zoom and viewport constraints: port intentional design, not every override. Avoid clipping and tiny labels. Source selectors include .compact-shell, .team-select-grid, .poke-card-layout, .recommendation-choice-grid, .battle-brief, .revealed-lead-grid, .stats-tabs and .modal.

The source references external sprites from Pokémon Showdown and other hosts, PokeAPI for a stats lookup, and third-party knowledge sources. Review rights, attribution, privacy and local-only behavior before adopting any external asset or catalog. No sprites or catalog bytes are reproduced here.

## Acceptance gates

Compare equivalent screenshots at 1440×900, 1366×768 and mobile; verify keyboard and pointer interaction, no hidden/clipped essential controls, and each full flow (team edit/cancel, preview, Analyze, reveal, feedback, restart, log, stats, damage and export). Keep M23 scoring unchanged during visual work. Test synthetic public fixtures separately from the private exact backup. Fresh browser boot, actual screenshot parity, historical semantic replay, cold-start and current-backup metadata preservation are not yet certified by this reference.

## New-chat continuity

Read this file and the current develop commit first; consult [roadmap](roadmap.md) and [M27/M28 contract](m27-product-restoration.md). Original HTML remains private at the ignored path specified in the [legacy README](../legacy/README.md). If exact bytes are unavailable, proceed with bounded design work using this inventory and explicitly report that limitation. Never assume the historical backup or original HTML is stored in the public repository.

## Mandatory layout parity gate — user feedback 2026-12-11
The original is the UX reference, not just the palette or feature checklist. M30's initial Register screenshot was rejected: four tall forms, repeated identity/selection text, absent visible artwork, interleaved full-timeline and quick-entry fields. Inspect exact source functions and CSS before touching each screen; port the information hierarchy, grouping, component dimensions and navigation first. For Quick T1, source anchors are `renderQuickTurnOneLogger`, `renderQuickTurnOneActor`, `renderQuickTurnOneTarget`, `.quick-t1-grid`, `.quick-t1-side`, `.quick-t1-actor`, `.quick-t1-controls`. Two side columns, horizontal actor identity + sprite + compact action/value/target, own moves from the stored build, rival move optional; visible Save Turn 1 / Full logger / Log match; full timeline and feedback must not be stacked into Quick T1. A shared draft prevents divergence. Do not infer observed actions from plans. Confirmed selection is separate from suggested identities. Compare original/native equivalent task screenshots and actual clicks/scrolls, including populated controls, not only an empty layout. Art placeholders are not sprite parity; routed/missing assets and real decoded art must be reported separately. Do not certify UX based on viewport fit alone. Apply same rule to Battle, Log, Stats, Settings and Damage; audit after functional migration, per user priority; continue preserving functional interaction patterns. No tactical changes in visual correction.
