# M24 — competitive trial guide

M24 packages M23 as an explicit local trial; it is not a stable release.
For the latest preparation and two-worker trial default see [M25](m25-performance-and-preparation.md).
The decision policy remains native-decision-m23-v1. The ordinary native
workspace still defaults to M16. No new tactical scoring or learning
changes, no official game legality certification.

## One-time setup

Linux/macOS or WSL (keep the clone and private data inside the Linux
filesystem). Native Windows is not supported by the launcher because
its local database privacy checks currently rely on POSIX permissions.
Only Linux CI was exercised. Python 3.12 recommended; Git and Node
22.18+ with npm for the separate catalog preparation. Chromium or another
modern browser for the workspace. No Python package installs for runtime.

From the root of the Team Lab develop checkout, follow the trusted
isolated pinned-source setup in [M15](m15-native-catalog.md). In particular,
generate private/catalog/showdown-md.json and retain the exact SHA-256
printed by the compiler. Do not use a hash from another machine/run,
download arbitrary compiled upstream code, or run the upstream server.
The upstream npm dependency audit had unresolved findings; this build
step is not a security-reviewed installer. Normal trial usage never
executes upstream code or requires Node.

Place the source backup at private/backup.json (optional). Initialize once:

    python3 scripts/trial.py init --sha256 COMPILER_PRINTED_SHA256 --backup private/backup.json
    python3 scripts/trial.py check

Replace the placeholder with the compiler's actual SHA-256. Omit
--backup for a new workspace. Init creates private/trial.json exclusively;
it never overwrites existing config. Use --config PATH before the
subcommand for another private config. Paths inside config must be
relative to the repo and resolve under private/. Port defaults to 8765;
--port 0 selects an available loopback port. Check verifies config,
catalog SHA and source backup shape; not full catalog semantic audit,
journal integrity or official legality. The launcher performs no network
downloads. If a catalog is replaced, explicitly review/update the
configuration; the pinned fingerprint is not silently refreshed.

## Daily usage

    python3 scripts/trial.py

Open the printed http://127.0.0.1 URL if browser launch is unavailable.
To suppress automatic browser launch: python3 scripts/trial.py run --no-browser.
Use Ctrl+C in the terminal to stop. The loopback server, token and
same-origin protections remain unchanged.

1. Copy the chosen six builds from the backup, or import a draft JSON.
   Audit projected source compatibility and review the actual game builds.
   Save the audited team as a local revision. Revisions are content
   deduplicated by catalog hash and complete draft; older revisions
   remain available. Server storage validates shape and SP budget,
   not full game legality. UI requires a passing projected audit.
2. Select six rival species or paste six exact selectable names separated
   by commas/newlines. Unknown identities or duplicates reject the
   entire paste. Replacing rival identities clears any stale rival draft.
3. Analyze with M23 selected. Save preview before revealing opponent lead.
   Select actual bring/lead/Mega and reveal, then adapt Live T1.
   Record reveal and selected real plan before execution feedback.
4. Give SelectionWorked, LeadWorked, TurnWorked, used plan, adherence
   and W/L independently. If you deviate, report the actual adherence
   or your own plan. Learning remains read-only.
5. Start a new match without clearing the team. Unsaved work is discarded;
   saved preview/reveal/feedback remain in the native journal.
6. If you close after recording reveal, reopen and use saved sessions
   / review pending feedback. The original recorded plans are displayed;
   feedback is attached to that session, not the current team. Preview-only
   records can be reviewed but cannot resume the engine or recover
   missing live evidence.

Saved draft choices display the latest 100 revisions and the journal UI
the latest 50 sessions. Older records remain in storage and full export.
A catalog change is shown when loading a saved revision; re-audit it.
There is no auto-load or auto-save of unsaved builds.

## Evidence export

Close the server first, then:

    python3 scripts/trial.py export private/new-trial-evidence.json

The CLI exports all native journal sessions (including incomplete)
and all saved draft revisions, not merely the UI lists. It verifies
hash-chain and revision integrity. Export is bounded at 128 MiB;
oversize or corrupt evidence fails rather than silently truncating.
Output must be a new private JSON path. It contains personal team and
battle data; share only deliberately. Source backup fingerprint and
counts are included, not original legacy log bytes or file paths.
The separate databases are read sequentially, not a cross-database
atomic snapshot, hence stop the server before export.

The trial uses private/native.sqlite3 and private/native-drafts.sqlite3
by default. Keep both and trial.json, the original backup, and the
pinned catalog under private/ and out of Git. File permissions are
not encryption. Journal data is client-reported, not externally signed.
Do not overwrite the legacy backup or use it as the native database.

## Verification and boundaries

M23 final public and catalog CI 48663371949 / 48663371913 passed.
M24.4 commit 084449f, public CI 48671382422 passed: 207 Node,
99 Python tests, four actual Chromium loopback flows, zero page errors.
New trial test runs real CLI init/check/start, loads synthetic source
backup, copies/audits/saves builds, M23 Analyze and Live, records reveal,
stops and restarts the server, loads draft, tests paste/reset, recovers
pending feedback, and verifies source backup/catalog bytes unchanged.
First run found duplicate recovery-form HTML ID; corrected before PASS.
M24.5 adds full export verification; consult its functional CI.

The older private Engine 51/schema 36 backup (332 logs, five teams)
was inspected with a local reproduction of the build-conversion code:
all five teams converted structurally, source bytes unchanged. The
local reproduction did not match the connector-reported Git blob hash,
so it is not an exact checkout test. Real M-D audit, actual Aegis
recommendations, current Engine 52 migration and historical regression
suite are still NOT VERIFIED. No private data committed.

No promotion to main, no active learning, no claim of full legacy
parity. M23 performance remains as measured previously; M24 does not
change the ranking/search algorithm. Remaining work includes private
A/B comparison, actual gameplay feedback, performance, tactical coverage,
official legality and independent holdout before stable release.
