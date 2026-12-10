"""Read-only exact-context feedback for display; never adjusts engine scores."""
from decision_snapshot import digest, verify_record, verify_run
from session_store import LABELS


def context_for(record, regulation):
    inputs = record['body']['inputs']; meta = inputs['metadata']
    return {'teamBuildSha256':digest(inputs['effective']['team']), 'season':meta['season'],
            'knowledge':meta['knowledge'], 'engine':meta['engine'],
            'referenceSha256':inputs['provenance']['referenceSha256'],
            'strategyRevision':digest(inputs['provenance']), 'regulation':regulation}


def report(journal, entry):
    first = entry['preview']['payload']; record = first['record']; preview = first['preview']
    if not verify_record(record, preview): raise ValueError('Invalid preview record')
    inputs = record['body']['inputs']; boundary = record['body']['capturedAtUtc']
    context = context_for(record, first['regulation']); rivals = sorted(inputs['metadata']['rivals'])
    # Match the entire opponent preview as well as build/version context. The same
    # fixed preview cutoff is used for both phases; no feedback from this session.
    evidence = [e['payload'] for e in journal.evidence_before(context, boundary)
                if sorted(e['payload']['opponentPreview']) == rivals]
    complete = entry.get('complete')
    if complete and (not verify_run(complete['payload']) or complete['payload']['decisionRecords']['preview'] != record):raise ValueError('Invalid completed decision')
    live = complete['payload']['live'] if complete else None
    def counts(): return {label:0 for label in sorted(LABELS)}
    rows = []
    for row in preview['rows']:
        selection, lead = counts(), counts(); turns = {}
        for p in evidence:
            if sorted(p['actualBring']) != sorted(row['names']): continue
            if p['selectionTested']: selection[p['selectionWorked']] += 1
            if sorted(p['actualLead']) != sorted(row['lead']): continue
            if p['leadTested']: lead[p['leadWorked']] += 1
            if not p['turnTested']: continue
            phase, plan = p['turnDecision'], p['plan']
            if phase == 'preview': line = row.get('turn' if plan == 'primary' else 'turnAlternative')
            elif live and row is preview['rows'][0] and sorted(p['opponentLead'] or []) == sorted(live['revealed']):
                line = live.get('primary' if plan == 'primary' else 'alternative')
            else: continue
            if line and line == p['turnPlan']:
                key = ':'.join((phase, plan, p['adherence']))
                turns.setdefault(key, counts())[p['turnWorked']] += 1
        rows.append({'rank':row['rank'] if 'rank' in row else len(rows)+1,'selection':selection,'lead':lead,'turn':turns})
    return {'mode':'shadow-only','cutoff':boundary,'matchedFeedback':len(evidence),'rows':rows}
