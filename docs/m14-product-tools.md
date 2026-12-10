# M14 — Product parity and independent tools

## M14.1 — Read-only history and exports

The new product-data service pages original backup records by source index,
filters exact raw team/season/result labels and searches display metadata.
Missing feedback remains empty, no dates or chronology are inferred, and
raw details include snapshots, timeline, review notes and unknown fields.
The working export includes saved team revisions, not journal sessions.
Original export preserves JSON values, not bytes; use BackupArchive for
byte-exact preservation. Journal exports have their own explicit format.
No imported evidence enters scoring or Learning.

The same local Host/token/Origin controls protect the four new POST routes.
UI uses textContent for all records, explicit user-triggered downloads, no
external services. New tests exercise filter/pagination/detail/export and
HTTP route authorization. Browser UI and real-engine regression remain
separate gates. All test fixtures are synthetic; no user backup published.

Product direction: original HTML feature coverage is a floor, not a demand
for preserving known defects. New independent tools may improve on legacy
behavior if evidence and tests establish the improvement. Keep old ranking
and reference artifacts unchanged until actual differential tests pass.

## M14.2 — independent data workspace and timeline presentation

The recovered older Schema 36 / Engine 51 backup (332 logs, five teams)
was inspected locally to identify the actual raw fields. It is not the
latest 336-log M12 reference. No private data or IDs are committed.
Timeline presentation explicitly preserves attemptedMove and move, targets,
HP/status, field, and unknown/missing values. Raw Selection/Lead/Turn
label counts are separate and are not evidence attribution.

    python scripts/data_workspace.py private/backup.json --port 8765

This mode starts without HTML, generated kernel, Node process or SQLite
journal. Only read-only history, detail and original JSON export are
enabled. Engine routes return unavailable; normal application retains its
existing methods. M-D validation drafts cannot be exported as ordinary
working backup revisions. First M14.1 CI failed on an overly broad
single-character test query; refined the fixture filter, not search
semantics. Tests cover standalone HTTP behavior without engine.

## M14.3 — independent resolved-input damage calculator

The new domain module implements level-50 ordinary damage from explicitly
resolved stats, power, typing, stages, stat/power/final fixed modifiers,
actual target count, weather, critical, resolved burn and immunity.
Damage order follows the independently reviewed secondary Champions guide
https://pokespread.com/articles/pokemon-champions-damage-formula/ and the
existing M11 neutral attack-stat references. Includes 16 rolls, percentage
of maximum HP, guaranteed survival and exact cumulative KO odds for one,
two and three independent landed hits at unchanged state. No accuracy,
healing, Sash, conditional power, multihit, inferred item/ability effects,
full battle simulation or legality. No change to ranking. This is a
candidate pending actual-kernel/in-game differential checks, not full
damage-calculator certification. Twelve public Node tests added.

## M14.4 — standalone damage workspace and real browser test

The local UI now exposes the resolved-damage calculator with all stat,
typing, stage, field and modifier inputs, sixteen rolls, KO odds, and
an inspectable arithmetic trace. It uses only explicitly allowed same-origin
source modules. No API call or private data is required by the calculator.

    python scripts/data_workspace.py --port 8765

With no backup supplied, the same server runs the tools-only view. The
history and backup export panels are hidden and their API calls reject
missing data. Standard app and validation app also expose the calculator.
Added actual browser-to-loopback synthetic-data E2E CI job covering
history, timeline, original JSON download, damage, input rejection,
mobile width and page errors. Real private runtime E2E remains separate.

The first browser run reached the history/timeline/download path but failed in a string-based Playwright wait under the actual restrictive CSP. Replaced those waits with locator assertions; no CSP relaxation or security bypass.

## M14.5 — offensive and bulk Stat Point benchmarks

The independent calculator now enumerates offensive investment 0..32
and all HP/Def or HP/SpD pairs under an explicit available SP budget
(0..66, each stat capped at 32). Nature is validated and uses the
previously characterized Champions level-50 stat formula. The target
is exact conditional cumulative KO or survival probability after
one to three independent landed hits; comparisons use integer
combination counts, not rounded display percentages. For bulk,
max/current HP are recalculated from explicit base HP and chip;
already-fainted candidates are skipped. Returns minimum total SP
and the non-dominated qualifying allocations, or the best achievable
chance if the target is impossible. No full-build legality claim.
Seven public tests, including exhaustive small-budget frontier comparison,
and new real-browser benchmark interactions. Actual damage kernel
comparison remains pending.

First benchmark CI had an impossible guaranteed-KO fixture at 60 HP; adjusted the test target to 55 HP (qualifies only after investment). Strengthened the bulk fixture so its exhaustive Pareto comparison contains multiple alternatives. No change to formulas.
