"""Local-only journal inspection and explicit feedback registration."""
import argparse
import json
from pathlib import Path
from session_store import Journal, LABELS, ADHERENCE


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('journal',type=Path)
    sub=p.add_subparsers(dest='command',required=True)
    r=sub.add_parser('inspect');r.add_argument('session')
    f=sub.add_parser('feedback');f.add_argument('session');f.add_argument('--bring',nargs=4,required=True);f.add_argument('--lead',nargs=2,required=True)
    for name in ('selection','lead-worked','turn'):
        f.add_argument('--'+name,choices=sorted(LABELS),required=True)
    f.add_argument('--plan',choices=('primary','alternative','own','unknown'),required=True);f.add_argument('--adherence',choices=sorted(ADHERENCE),required=True);f.add_argument('--turn-decision',choices=('preview','live'),required=True);f.add_argument('--result',choices=('win','loss','unknown'),default='unknown')
    s=sub.add_parser('summary');s.add_argument('session');s.add_argument('--before',required=True)
    b=sub.add_parser('abandon');b.add_argument('session')
    a=p.parse_args()
    if not a.journal.is_file():raise ValueError('Expected existing journal')
    with Journal(a.journal) as j:
        entry=j.read(a.session)
        if not entry['preview']:raise ValueError('Unknown session')
        if a.command=='feedback':
            value=j.feedback(a.session,actual_bring=a.bring,actual_lead=a.lead,selection=a.selection,lead=a.lead_worked,turn=a.turn,plan=a.plan,adherence=a.adherence,turn_decision=a.turn_decision,result=a.result)
            report={k:value[k] for k in ('selectionTested','leadTested','turnTested')}
        elif a.command=='summary':
            if not entry['feedback']:raise ValueError('Expected feedback to select context')
            context=entry['feedback']['payload']['context'];report={'context':context,'summary':j.summary_before(context,a.before),'candidates':j.candidate_evidence_before(context,a.before)}
        elif a.command=='abandon':
            j.abandon(a.session);report={'status':'abandoned'}
        else:
            top=entry['preview']['payload']['preview']['rows'][0]
            report={'status':'complete' if entry['complete'] else 'abandoned' if entry['abandoned'] else 'preview', 'purpose':entry['preview']['payload']['purpose'],'top':{k:top.get(k) for k in ('names','lead','turn','turnAlternative','megaPlan')},'live':entry['complete']['payload']['live'] if entry['complete'] else None,'hasFeedback':entry['feedback'] is not None}
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)

if __name__=='__main__':main()
