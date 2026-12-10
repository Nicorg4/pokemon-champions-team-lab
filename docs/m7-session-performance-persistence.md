# M7 — Interactive session, private persistence and performance candidate

## Sources and scope

Reopened the attached handoff, both Engine 52 / Schema 36 references and the actual 336-log, five-team backup. Exact registered SHA-256 values unchanged at the end; the current backup supersedes the older handoff. Both original embedded scripts per reference pass node --check. Prior CI #197 passed. The M6 local compatibility bundle and original code/data artifacts are unchanged. No current regulation/learnset verification, new strategic weights, species-specific decisions or released engine version.

## M7.1: Local application session

scripts/session_runtime.py adds a context-managed, one-worker interactive session over the existing trusted Node compatibility bridge. It captures and saves preview before revealing any opponent lead, returns a detached preview, validates that reveal names identify two distinct members of the resolved preview, preserves the same process until reveal or finish, and records completion or explicit abandonment. Engine deadline and post-preview idle limit are separate. CLI accepts the actual two revealed slot indices only after displaying the preview; blank line finishes without a reveal. Invalid reveal can be corrected through the API before completion. No external server, DOM, browser or new UI framework. No arbitrary code input; existing verified bundles only. Context manager required; abrupt process termination may leave an incomplete preview requiring explicit abandonment, not resumable live state.

M6 one-shot runner and record contract remain available. The new session captures regulation as an explicit caller label, not verified legality. Original legacy providers still run in the compatibility kernel. SQLite journal is a local application layer, not an encrypted or authenticated storage service.

## M7.2: Private journal and evidence

scripts/session_store.py implements separate append-only preview, complete, abandoned and feedback events, each with SHA-256 content digest, UTC availability and transactional phase constraints. Database must be a .sqlite3 file under private/ with private file mode; raw archives and decision journals cannot be opened as each other. Local hashes and SQL triggers are integrity checks, not security against a malicious local administrator, trusted timestamps or digital signatures. No destructive rewrite, duplicate completion or duplicate feedback through the API. Feedback correction workflow and crash recovery are still future work. scripts/journal_cli.py exposes inspect, feedback, summary and abandon.

Feedback stores actual Bring and Lead, explicit selection/lead/turn label (worked, partial, failed, unknown), primary/alternative/own/unknown, exact/partial/deviated/unknown adherence and W/L separately. Self-reported feedback is not independently verified battle execution. Only the tested top quartet and lead get selection/lead attribution; a different lead/quartet remains not-tested even if it was another suggested option. Tactical evidence requires those adopted choices plus an existing explicitly chosen preview/live primary or alternative and exact/partial adherence; phase, plan and adherence stay separate. Own/deviated/unknown plans receive no tactical recommendation credit. This conservative attribution is a design choice; alternate ranked recommendations and explicit executed action comparison remain pending.

Candidate evidence buckets and summary require strict availableAt < explicit offset-aware cutoff; filter exact team/config hash, engine/reference, strategy provenance, regulation, season and knowledge. No W/L-derived target, no priors, no score weighting, no pooling different builds or runtime revisions. Replays and validations cannot submit feedback. New evidence is NOT fed into the legacy learning scorer yet, and no imported historical data is used as new learning evidence. No retroactive historical availability claim.

scripts/replay_session.py reproduces completed decisions in a separate non-learning journal, checks exact source/runtime provenance before Analyze, then full inputs, preview, live and mechanic counts (excluding measured helper duration). Both original session and combined-cache candidate variants supported. Original source journal unchanged.

## M7.3: Session and risk-cache gates

Existing cache probe was made optional in the session (off default; audit checks every hit; cached skips recomputation). Bypass the tactical memo after preview. Synthetic same-object mutation demonstrated that context identity alone can become stale; audit catches it. Separate stricter field-scoped diagnostic creates a unique token per withField invocation and restores it even on exception; bypasses outside that exact field and after preview. Nested/reentered field contexts have separate caches. This reduces, not eliminates, potential same-scope mutation risk.

All nine final session comparator executions matched saved M6 records exactly (135 complete saved rows, metadata, effective inputs, generated counts and selected live outputs). Each persisted and reopened its journal; duplicate revealed slots rejected, returned copy mutation did not change preview. Preliminary six session comparisons also passed, but are not included in the final nine. The two historical cases below use current team builds, exact recorded preview names and explicit reveal only, with all execution history/intel excluded; these are reconstructions, not exact historical replays or a current legal-team check.

| Fixture/reference | Normal control s | Risk audit s | Risk cached s | Audited repeated hits |
| --- | ---: | ---: | ---: | ---: |
| Mixed roster GK-01 | 28.130 | 28.423 | 15.313 | 8,010 |
| Aegis I5b | 42.458 (preliminary off) | 42.734 | 18.296 | 12,036 |
| Aura Multi-TR reconstruction GK-01 | 31.949 (M6) | 32.041 | 18.279 | 8,566 |
| Luca Garchomp/Ditto reconstruction GK-01 | 55.379 (M6) | 56.170 | 23.863 | 13,770 |

Four stricter-scope runs also passed complete output comparison: mixed audit 27.810 s / cached 15.118 s, 7,368 repeated-hit checks; Aegis audit 42.927 s / cached 20.468 s, 11,172 checks. Exact output parity on these fixtures, not certification of all possible field/build/evidence changes.

Actual interactive CLI preview-only test passed, then synthetic feedback registered in a dedicated private test journal. Query at feedback timestamp returned zero eligible records and query after returned one; inspection returned complete. Journal replay of mixed cached decision passed with exact preview/live/inputs/counts (14.082 s), no original backup loaded. Synthetic labels are test-only, not user feedback.

Historical reconstruction diagnostics: Aura Multi-TR selected Incineroar + Kleavor and on revealed Indeedee/Armarouge used Throat Chop into Armarouge + X-Scissor into Indeedee, matching the handoff's live line. Luca Garchomp/Ditto selected Rillaboom + Primarina and Fake Out + Moonblast into Garchomp, different from the historical positive-control requirement of Rillaboom + Salamence with Fake Out into Ditto and Draco Meteor into Garchomp. This discrepancy is OPEN, not a confirmed regression or PASS; the old full builds and decision-time evidence are not available in that record. Current roster still contains the historical Salamence moves. Both reconstructions maintain parity under caching. No complete historical suite or semantic strategy certification.

## M7.4: Combined performance candidate

A Node CPU profile of the mixed roster in risk-cached mode (15.464 s Analyze, 17,168.3 ms sampled across full invocation) showed normalizePokemonName at 49.57% self CPU sample time (8,509.8 ms). Other notable named self times: baseSpeciesNameForMember 4.66%, canonicalMoveName 2.75%, findPokemonByName 2.55%, speciesKnowledgeFor 2.33%. Raw profile stays private; full-invocation samples are not Analyze-only measurements.

Inspected the exact legacy normalizer in both references: string-only Unicode NFD / regex / lowercase normalization has no state, catalog or alias-map reads. A bounded Map memo caches exact primitive strings only (length <=256, at most 8,192 entries per fresh worker). Non-string coercions and oversize/full-cache entries take the original function; no new normalization rules or alias changes. Audit recomputes each hit and checks Object.is. Synthetic tests cover empty/Unicode/gender/forms, non-string values including mutable toString, and storage bound. This is combined with the stricter one-field tactical memo; the original normal runtime is unchanged.

Eight complete combined audit/cached executions passed across the four cases, 120 complete saved rows and selected Live T1 outputs, effective inputs and other mechanics counts identical to controls.

| Fixture | Normal control s (above) | Combined audit s | Combined cached s | Normalization hits recomputed | Tactical hits recomputed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mixed | 28.130 | 34.304 | 5.078 | 28,652,914 | 7,368 |
| Aegis | 42.458 | 53.909 | 6.790 | 42,284,593 | 11,172 |
| Aura Multi-TR | 31.949 | 40.077 | 5.885 | 32,323,046 | 7,914 |
| Luca positive-control reconstruction | 55.379 | 66.387 | 7.933 | 53,725,343 | 13,007 |

Total 156,985,896 exact normalization hit checks and 39,461 exact tactical hit checks, not independent battles/scenarios. Name call counts are lower in the combined cached path because tactical reuse avoids entire downstream calculations. These are single sequential observations per variant, not repeated randomized benchmarks; different harnesses/instrumentation for normal vs combined, elapsed time excludes user wait and boot. Below-8-second goal observed in all four tested previews, not certified globally or for production.

scripts/fast_session_runtime.py exposes the candidate as a separate opt-in interactive adapter. Audit is default; explicit --cached skips per-hit recomputation. Checks accounting before serializing; exact patched kernel/mechanics/adapter/runner hashes in provenance. Original M6 and M7 standard modes unchanged. Mixed audit session passed (34.120 s; 28,652,914 normalization checks, 7,368 tactical checks). Aegis actual interactive cached CLI passed (6.773 s; 20,639,531 normalization hits, 11,172 tactical hits), all 15 recommendations/live/counts identical. Journal replay passed (7.121 s), and rerun after final journal/archive schema guard passed (6.784 s), all outputs and counts equal. Runtime candidate remains experimental because the tactical memo still assumes stable inputs within one evaluation.

## M7.5: Full backup migration and lossless archive

Expanded migration audit to 12 historical fields. Both references restored all 336 unique IDs, five teams, Engine 52 / Schema 36. Original Chromium boot with teamLabReady true, offline full backup import and zero page/unexpected console errors. Compare reduced 12-field migration views in Chromium and Node: exact equality in both references. Source equality NOT PASS: 10 fields (3,360 values per reference) identical, including five engine/knowledge metadata fields, createdAt, all three feedback labels and candidateSnapshot. 181 battleTimeline objects and 10 turnActionAdherence objects differ from original backup in BOTH environments.

Detailed differences: 508 own + 508 opponent actor attemptedMove keys added; no other timeline path changes in the tested backup. Adherence status and matchedActions changed in 10 logs; targetMismatches removed in five. Status transitions: partial -> exact (5), own -> exact (3), own -> partial (2). normalizeLog recomputes adherence from normalized timeline using effective legacy turnActionAdherence; these changes predate Node. They may affect learning attribution. Do not treat normalized historical views as raw evidence or overwrite original values. The source-equality diagnostic deliberately exited 1 in both references; browser/Node parity diagnostic exited 0. No claim of complete migration or old-regression correctness.

scripts/backup_archive.py archives the original bytes in a separate private SQLite BLOB with SHA-256 and aggregate manifest. Idempotent content-addressed addition, verified read and non-overwriting export. Actual 4,854,528-byte backup archived and exported; cmp and original SHA-256 matched exactly, 336 logs/five teams preserved. Separate file schema, private mode, no automatic import to learning, no encryption/authenticity claim. Raw archive does not solve historical interpretation/reclassification; keep raw and derived views separate.

## Verification and reproduction

31 Python unit tests passed (18 added since M6), 64 Node tests remain, public CI includes both. All new/updated source and test blobs checked against the local files; no private fixture/record/profile/backup uploaded. Original HTMLs and backup unchanged. Local Python syntax and relevant Node syntax checks pass. Full private comparisons separate from public CI.

Use Linux, Python 3 and Node 22, local exact bundle, private paths; Chromium/Playwright only needed for migration-view comparator. No timeout is a pass.

    python scripts/session_runtime.py private/engine.json private/backup.json private/sessions.sqlite3 --team <key> --season <label> --regulation <label> --rivals <six names>
    python scripts/fast_session_runtime.py private/engine.json private/backup.json private/sessions.sqlite3 --team <key> --season <label> --regulation <label> --rivals <six names> --cached
    python scripts/journal_cli.py private/sessions.sqlite3 inspect <session>
    python scripts/replay_session.py private/engine.json private/sessions.sqlite3 <session> private/replay.sqlite3
    python scripts/compare_session_modes.py private/engine.json <M6-record> private/validation.sqlite3
    python scripts/probe_normalization_cache.py private/engine.json <M6-record>
    python scripts/reconstruct_regression.py private/engine.json private/backup.json --log-prefix <local ID prefix> --out private/reconstructed.json
    python scripts/check_node_migration.py private/engine.json private/backup.json
    timeout -k 2s 100s python scripts/compare_migration_views.py private/engine.json <trusted-html> private/backup.json
    python scripts/backup_archive.py private/archive.sqlite3 add private/backup.json

Quote multiword names. Omit --cached in fast CLI for audit mode. The archive is not a session DB. All source inputs trusted; vm is not a sandbox. Public repo does not distribute generated catalogs/bundles or raw data. No user interface/HTTP service/deployment. No production release or main merge.

## Remaining gates

Prioritize remaining learning attribution and raw-vs-derived migration, then integrate safe evidence adapters with cold-start damping. Test more actual legal unseen rosters against current verified regulation, reconstruct remaining historical cases with explicit provenance and investigate positive-control divergence. Keep Tailwind semantic candidate separate until regression gates. Reduce remaining kernel mechanics/knowledge dependencies, add repeated controlled benchmark and validate in-scope tactical mutations, then thin application UI. Engine 52/Schema 36 references still the production baseline; no comprehensive regression, legal cold-start, persistence-origin or release certification.
