# Competitive Trial 0.1.0-rc.1

Candidate, not a stable release. The tactical policy remains
native-decision-m23-v1. The local trial uses M23 and two workers when
available. It does not require the legacy HTML, a legacy bundle,
history or an upstream runtime during normal play. Learning is inactive.

## Installation from the source package

Extract the verified source ZIP into a new directory. The SHA-256 and
embedded source manifest are integrity checks, not a digital signature.
No game catalog, personal backup, database or upstream executable is
included. Keep your original backups and any existing installation
separate. Linux/macOS/WSL inside Linux filesystem; Linux CI is the
tested platform. Python 3.12 recommended. Node 22.18+ and Git/npm are
needed only for one-time catalog build or optional offline audit/replay.

Prepare the catalog in a disposable environment without private data:

    python3 scripts/prepare_trial.py --build-catalog --accept-upstream-risk --catalog-only

This executes pinned Showdown source and installs its locked
dependencies with npm lifecycle scripts disabled. The earlier upstream
dependency audit still has unresolved findings; this is NOT a sandbox
or a security-reviewed installer. Do not build on a sensitive workstation
with personal data available to the executing account. Transfer only
the inert catalog and the exact printed SHA-256 to the normal local
trial directory. No upstream runtime is used during play.

Adopt the trusted catalog and optionally copy the source backup:

    python3 scripts/prepare_trial.py --catalog /path/to/showdown-md.json --sha256 COMPILER_PRINTED_SHA256 --backup /path/to/backup.json
    python3 scripts/trial.py check
    python3 scripts/trial.py

Omit --backup for new teams. The setup is exclusive and will not
overwrite differing files or a previous trial configuration. If you
already prepared a compatible trial, use its existing config and
journal instead. Keep private/ out of Git. Normal local server is
loopback only, not a shared network service. Local file permissions
are not encryption.

## Check your team before the first real match

    python3 scripts/trial.py teams
    python3 scripts/trial.py audit --team TEAM_KEY

Or audit a complete native draft:

    python3 scripts/trial.py audit --draft /path/to/draft.json

These optional offline audit commands use Node on inert data only.
PROJECTED_PASS means the projected catalog accepts the explicit build,
not official regulation approval, TeamValidator approval, or complete
mechanical support. Review unknowns, unsupported moves, abilities and
items; do not silently replace a build to make a diagnostic pass.
The audit does not change the draft or record learning evidence.

## Play

Copy your six builds from the backup or import a draft. Audit in the
builder and save a revision. Paste six rival identities. Analyze,
save preview before reveal, select actual Bring 4/Lead/Mega, adapt,
record reveal, then play. Record selection/lead/turn feedback separately
from win/loss and actual adherence. You can add qualitative notes.
Start a new match retaining the team, or recover pending feedback
from saved sessions after restart.

After closing the server:

    python3 scripts/trial.py export private/new-trial-evidence.json

Share this evidence only deliberately; it contains private builds and
decisions. Do not commit it. It is not the original backup format.

## Release scope

The package is an experimental source-only candidate. Passing the
clean-package gate is not a private Aegis audit, historical replay
certification, an official legality decision, or proof of superiority
over the previous HTML. Full game mechanics and T2+ remain partial.
See M23/M24/M25 documentation. A real Aegis audit and comparison must
run on the exact current draft and actual pinned catalog without
publishing private data. Old backup builds are current-build diagnostic
inputs only, not historically reconstructed battle sets.

### Optional local Pokémon art (M29.6)

If you have authorized PNGs, place them in `private/sprites/` named by exact projected catalog species ID, including form suffixes when applicable (not display-name guesses). Maximum 512 KiB and 1024×1024 pixels per PNG. Restart Trial; Settings reports how many IDs have valid local headers. Missing or undecodable images use the identity fallback. No remote downloads, no asset distribution, no effect on the engine or journal. The source-only package deliberately excludes all local sprites.

### Automatic I5b sprites (M29.10)
Sprites now load automatically from the same Showdown Gen5 URL family and fixed I5b exceptions when local PNGs are missing. Settings → Sprites → Cargar sprites desde internet can disable network art (preference local to browser origin). Remote sources see the image identifier and normal request metadata including IP; no referrer, backup or build payload is sent. Local-only fallback is still supported. Missing art leaves the catalog identity visible; source package contains no third-party images. Native shiny preference is not implemented.

### Register and recovery (M30)
After recording reveal, Quick T1 / Register accepts own and optional rival observed actions, field state, later turns, explicit actual Bring/Lead, direct opponent observations and metadata. Save draft stores a session-bound append-only revision in the private native SQLite database. Log → Native sessions → Ver recovers the same draft after restart; final feedback and final register revision commit together. Later observation edits append a correction with reason, without rewriting preview/reveal/feedback. A preview-only session can be revalidated in a fresh worker using its exact original snapshot before enabling Live. No future observations are fed to ranking or Learning. Exported evidence includes all register revisions; legacy backup stays read-only. Native pack restore into fresh private databases is available; merge into an existing journal is not.

#### Restore native evidence in a new installation
Create a second config with the same pinned catalog and source backup, and a new nonexistent journal path. Example (replace paths/hash with your own):

```sh
python scripts/trial.py --config private/restored.json init --catalog private/catalog/showdown-md.json --sha256 YOUR_CATALOG_SHA256 --backup private/backup.json --journal private/restored.sqlite3
python scripts/trial.py --config private/restored.json restore private/exported-evidence.json
python scripts/trial.py --config private/restored.json run
```

The restore command verifies existing preview/reveal/feedback hashes, every register revision, draft fingerprints, matching source backup manifest and database integrity before publishing new private databases. It refuses existing targets, catalog/source mismatch and malformed packs. No merge or overwrite, no signature/authenticity certification, no automatic activation of Learning. A hard process interruption between publishing the two files may leave an orphan draft database; use a new path and retain the source pack.

### Local acceptance preflight (M34.8)

    python3 scripts/check_trial_acceptance.py --backup private/backup.json --i5b private/legacy/pokemon_champions_team_lab_engine52_rr25dev_i5b_aegis.html --catalog private/catalog/showdown-md.json --sha256 YOUR_CATALOG_SHA256

No HTML execution, upstream network, real journal writes or private output records. `READY_FOR_MANUAL_REVIEW` means input readiness only, not visual parity, legal certification, historical replay or stability. Use `--structural-only` with an older backup to test just its bounded read-only compatibility (exit zero for that specific PASS). The raw download in Settings preserves the original bytes when available; native sessions/revisions still require the separate Trial evidence export.

### Private M23/M31 decision comparison (M34.8)

Use an explicitly prepared `team-lab-private-review-v1` case pack (see `prepare_native_review.mjs`, maximum 10 cases in this command). Each case includes the current six-build draft, six rival preview identities and two reveal slots; optional actual selection must be supplied explicitly. Historical previews with current builds are diagnostics only.

    node scripts/compare_native_candidates.mjs private/catalog/showdown-md.json YOUR_CATALOG_SHA256 private/cases.json private/new-candidate-review.json 2

The aggregate stdout contains counts; the detailed report is private, contains selection/actions, and must not be committed. A successful comparison means supported decisions with locked same-selection Live and unchanged preview snapshots, not real tactical superiority. No historical replay, learning or promotion.

M35.1: prepare a case pack with the optional final argument `10` for the M23/M31 comparator (the legacy comparator still supports 30). The comparator reuses a preview only within the exact same ordered draft, rival identities and supplied rival build context in one run. Reuse is counted separately; per-row Analyze times describe the shared computation, not additional elapsed time. Joint plan comparison ignores action display/order while retaining move, actor, target and replacement. Raw challenger held delta and actually selected held delta are distinct diagnostics.
