# M8 — Local application, shadow learning and broader performance checks

## Scope / sources

The attached Engine 52 / Schema 36 I5b and partial GK-01 references and the 336-log, five-team backup remain the trusted local inputs. Their SHA-256 hashes match the baseline registry. The handoff names an older backup, superseded by the current attachment. Prior CI #233 passed on 53fb55a. No changes to the original HTMLs, backup, legacy strategy, existing coordinators, fast-session implementation or main.

Regulation and Season rechecked on 2026-12-10 via official pages:
- https://champions-news.pokemon-home.com/en/page/878.html — M-D, 2026-12-02 02:00 UTC through 2027-03-03 01:59 UTC, distinct held items, one Mega Evolution per battle.
- https://champions-news.pokemon-home.com/en/page/884.html — M-9, 2026-12-02 02:00 UTC through 2027-01-06 01:59 UTC, M-D.
- https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf/en/pokemon.html — official eligible roster page returned only the title in text retrieval. Individual species, Mega, moves, abilities and item legality not certified in this milestone. Local knowledge remains September or partial December.

## M8.1: thin local application

scripts/local_app.py adds a single-user, synchronous HTTP adapter over the existing DecisionSession / FastDecisionSession and Journal. It binds 127.0.0.1 only, validates exact Host, requires a random per-process token for API access and exact Origin for API mutations, bounds JSON request size, sets no-store and a restrictive CSP, serves only three explicit static assets, and does not serve arbitrary filesystem paths or raw backups. Browser requests cannot choose executable paths, supply code or replace the bundle. The data is supplied by trusted local files at startup. This is not an authenticated multi-user service, an encrypted store, a security audit or a security boundary against malicious local processes. Do not expose it to the network.

The app supports one active preview, completes or abandons it, expires idle workers, returns a reduced view of saved recommendations and reveals and allows opening up to 20 recent sessions through the journal. An active preview can be retrieved while the process is still alive; after a restart an unfinished preview is not resumable. The server is synchronous, so no progress streaming or cancellation mid-Analyze. Local session records remain private. The normal uncached mode is default; combined audit and fast candidate are explicit options.

app/index.html, app/app.js and app/style.css implement a Spanish responsive UI: team/build display (no editing), six rival names, explicit season/regulation, mode, top recommendation, Mega plan, T1 and alternative, ranking, reveal, feedback and recent sessions. No framework dependency. Build Audit is shown as a local readiness check, not current legality. Feedback labels begin unknown, actual Bring/Lead must be selected. Values are rendered with textContent. No external asset/network dependencies. React/TypeScript migration remains deferred until app contract stabilizes. Only the top recommendation drives Live T1.

## M8.2: shadow learning evidence

scripts/learning_shadow.py is read-only and does not affect engine scores. It uses exact team/build/config, reference/engine/strategy revision, Season/regulation/knowledge and full opponent preview identity set. It filters evidence strictly before the original preview capture time, even when rendering a completed live decision. Selection is matched by actual Bring, Lead by Bring and lead, and Tactical by adopted recommendation, exact line, decision phase, selected plan, adherence and revealed pair (for live). Unknown, own/deviated and non-adopted choices are not converted into positive credit. W/L does not set dimensional labels. No pooling across versions or new teams, no arbitrary scoring adjustments and no import of the ten historical adherence reclassifications. Very conservative exact-context match may yield little evidence; this is a diagnostic first step, not full learning integration or validated generalization.

## M8.3: verification

Five new public tests passed (36 Python total, existing 64 Node). They cover cutoff, wrong season/preview exclusion, dimensional separation, exact live reveal/line, own/deviation exclusion, loopback Host/token/Origin, bad request bodies and static path allowlist. All new Python scripts compile; app/app.js passes node --check. Nine source/asset/test/harness blobs match locally executed files. CI #246 passed on baab221.

Real API smoke (scripts/check_local_app.py): a new private test journal, GK-01 Aegis, matching M6 saved input and reveal. Two fast sessions, 15 rows each; all complete saved recommendation objects, metadata and Live T1 equal to the trusted control. Analyze 6.438 s and 6.504 s. Active state recovered with a separate HTTP request, duplicate reveal/new Analyze while active rejected, synthetic feedback saved once, duplicate feedback rejected. First decision still has 0 prior matches; the next has 1, and after reveal the exact live feedback bucket appears. The second recommendation remains identical. Server restart and recent session retrieval preserve results and feedback. Test-only journal and feedback, not real user evidence.

Attempted browser-server E2E in Chromium returned ERR_BLOCKED_BY_ADMINISTRATOR on loopback navigation; this is NOT VERIFIED, not a pass. No attempt to bypass the restriction. Separately scripts/check_app_ui.py renders the actual three UI files in Chromium with synthetic replies and network blocked; passes 15 rendered rows, duplicate reveal rejected client-side, actual Bring/Lead interaction, unknown feedback defaults, mobile width 390 with no horizontal overflow, zero page errors. This is an offline UI smoke, not browser-to-server integration.

## M8.4: expanded no-history performance/architecture validation

Two additional six-member combinations assembled from distinct existing build records (not stored team compositions), unique species and held item names, empty synergy/turn maps, no ruleProfile. Current M-D legality not independently verified. Each used GK-01, explicit M-9/M-D labels, six recognized distinct rivals and explicit reveal. Mixed2 against TR/sun/speed-control preview; mixed3 against mixed balance preview. Compared normal M6 run to real FastDecisionSession audit and cached runs in a separate validation-only journal; full metadata, all 15 preview rows, Live T1 and forward/risk/joint counts identical. Both local Build Audit readiness true. Six full invocations completed successfully, no timeout.

| Case | Normal Analyze s | Combined audit s | Combined cached s | Name hits audited | Tactical hits audited |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mixed2 | 33.689 | 39.560 | 6.463 | 31,973,537 | 8,172 |
| Mixed3 | 28.294 | 36.685 | 4.189 | 28,919,291 | 6,516 |

60,892,828 name-hit recomputations and 14,688 tactical-hit recomputations in two contexts, zero mismatches. These are calls, not independent matches. Four fast/audit comparisons (60 saved rows) against two uncached controls; exact parity. Together with M7's four previews, observed combined cached Analyze under 8 seconds in six distinct previews (4.189–7.933 s). Single observations, no controlled multi-run/global speed certification; concurrent development and other harness overhead may affect timing. In-scope mutation risk remains; fast mode still opt-in and normal execution unchanged. Not truly unknown legal builds or certified historical replays.

## Reproduce

Linux, Python 3, Node 22, exact local trusted bundle from M6, schema-36 backup. No new dependency for local HTTP app. Use a normal local browser at the printed loopback address; private directory, no network exposure.

    python scripts/local_app.py private/engine.json private/backup.json private/sessions.sqlite3 --port 8765
    python -m unittest discover -s tests -p 'test_*.py'
    node --test tests/*.test.mjs
    node --check app/app.js
    timeout -k 2s 180s python scripts/check_local_app.py private/engine.json private/backup.json <M6-control-record> private/new-test-journal.sqlite3
    python scripts/check_app_ui.py

UI smoke requires Chromium and Playwright. API smoke requires a matching backup/team/control with a live reveal and new test journal. Never use real feedback journal for tests. For broader validation use node_runtime.py to make the uncached control, probe_normalization_cache.py and FastDecisionSession in validation-only journal with identical explicit inputs. Keep fixture data private.

## Remaining work

No current-legal unseen-team suite, full historical regression suite, semantics fix for historical Luca positive control, Tailwind candidate integration, new original full-import/migration verification or persistence-origin browser E2E in this milestone. Prior M7 raw-vs-normalized adherence issue remains open; preserve original data and do not ingest derived labels blindly. Need candidate feedback-to-score policy with evidence and tests, remaining kernel port extraction, team/build editor and catalog legality refresh, independent browser-server E2E on an allowed local environment, crash recovery and repeated performance benchmark. No production release. Engine 52 / Schema 36 unchanged. No private backups, test journals, generated catalogs or raw fixture identities committed. Keep draft.
