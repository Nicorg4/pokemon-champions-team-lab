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
