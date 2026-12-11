# M30 — source-first Battle Lifecycle

Reference: I5b Engine 52 / Schema 36 / RR2.5 Dev I5b, SHA256 dfc25687e2f6c7a7206571da565bd594f74b2496efdac4a8e515f1a089455e0d. Exact source inspected, not just previous summary. Private historical control Engine 51 / Schema 36: 332 records, 177 structured timelines, 250 turns; 1,000 actor rows, 36 contain attemptedMove. No records or build names reproduced.

| I5b source function | Native port | Intentional differences |
| --- | --- | --- |
| newBattleSessionId, draftMatchesCurrentBattle, refreshRegisterDraftBattleSources | Immutable native preview session ID, register bound to reveal hash, cache per session, CAS revision | Never refresh historical decision using current draft |
| emptyBattleTimeline, normalizeTimelineActor, normalizeBattleTimeline, timelineAddTurn | Sequential turns with side/roster slot, observed action kind, attemptedMove, optional target, switch, Mega, HP, status, KO, ability/item, field and notes | Null flags mean unknown; no field inference from attempted moves; suggested next actors require confirmation |
| renderQuickTurnOneLogger, renderQuickTurnOneActor | Compact observed T1 in Battle, own/rival optional, move suggestions from snapshot or matching catalog | No copying planned action into actual action; arbitrary observed labels allowed, not certified legality |
| collectTimelineOpponentFacts, syncDraftFromTimeline, collectLogRivals, renderLogRivalDetails | Separate timestamped timeline and manual observations, confirmed reserve slots, conflict preservation | Manual turn unknown; no inferred legal-pool priors or overwriting reports |
| turnActionAdherence, syncRecommendationFeedback | Descriptive T1 comparison, separate human feedback, selection conflict guard | Target label insufficient to certify target identity; no automatic labels or learning |
| saveLog, beginEditLog | Atomic final feedback + register, later corrections append reason and retain original evidence | No in-place editing of decision or feedback; correction observations do not rewrite prior evidence |
| exportData, importData | Native evidence pack includes register revision chain; legacy archive unchanged | Native pack import/merge not implemented; current backup full migration gate pending |

DB migration v1→v2 adds native_register and triggers without rewriting native_events or changing historical event hashes. Revision body anchors reveal and, after finalization, feedback SHA; expectedRevision protects concurrent editors. Existing legacy/old native sessions remain readable; old register revisions get empty new fields on read without rehashing. Record origin is client-reported, not proof of played match or official legality. Existing preview and Live output replay ignores subsequent observations. No changes to selection weights or engine modules.

M30.1 backend and M30.2 UI passed public unit/browser + source-only package gates. M30.3 exact preview recovery and M30.4 manual observations require fresh CI. Full current private backup, Aegis replay, historical and cold-start gate remain unverified. See roadmap.

M30.4 initial browser control failed because its broad actor selector counted the six manual-observation cards in addition to the four timeline cards. Scoped the test to the timeline grid, and preserve disclosure state on rerender to avoid closing observation forms during editing. Clean source package had already passed.

M30.5: feedback drafts persist in the same register revision without creating a final event; UI syncs Battle and Log fields and notes, restores them after restart, and locks them during finalization. Server overwrites the final draft feedback copy with the authoritative immutable event; later corrections cannot change it. Register-state filter and descriptive completeness counters are separate from existing reveal-use metrics. No draft feedback participates in evidence counts. New schema fields are additive at read time, original hashes unchanged.

M30.6: inspected actual M30.4 browser screenshots, found Register buried below the full tactical briefing (4214 px full page) and stretched empty manual cards. A separate Recommendation subview for Quick T1 / Register keeps the compact saved Live plans visible, moves the existing feedback controls rather than cloning them, preserves Battle navigation, collapses manual selection editing and keeps optional details available. Add 1366×768 viewport and mobile overflow checks plus real-catalog Register/restart/finalization in the source package gate. No automatic observed actions or field changes.
