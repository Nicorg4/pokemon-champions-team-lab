"""Versioned observational register attached to immutable native decisions.

Inspired by I5b Quick T1, Battle Timeline and Register; no inferred actions,
field changes, matchup priors or automatic Learning. Slot identities refer
to the original preview, never to the currently loaded team.
"""
MAX_TURNS=30
ACTOR_TEXT=('move','attemptedMove','target','megaForm','hp','status','ability','item')
ACTOR_FLAGS=('mega','fainted','itemConsumed')
FIELD_FLAGS=('ourTailwind','rivalTailwind','trickRoom','ourReflect','ourLightScreen','rivalReflect','rivalLightScreen')
FIELD_TEXT=('weather','terrain')
ACTOR_KEYS={'slot','actionType','switchTo','noActionReason','order','targetRef',*ACTOR_TEXT,*ACTOR_FLAGS}
DRAFT_KEYS={'actualBring','actualLead','turns','date','rank','matchType','mvp','archetype','comment','rivalBack','rivalObservations','outcomeCause','outcomeCause2','feedbackDraft'}
OUTCOME_CAUSES=('', 'Recomendación','Matchup / equipo','Ejecución propia','Error propio','Error rival','Ejecución rival','RNG','AFK / timeout')

def blank_feedback():
    return {**{k:'unknown' for k in ('selection','lead','turn','plan','adherence','result')},'notes':''}

def normalize_feedback_draft(raw):
    if not isinstance(raw,dict) or set(raw)-set(blank_feedback()):raise ValueError('Invalid feedback draft')
    d={**blank_feedback(),**raw}
    for k in ('selection','lead','turn','adherence'):
        if d[k] not in ('yes','partial','no','unknown'):raise ValueError('Invalid draft feedback label')
    if d['plan'] not in ('primary','alternative','own','unknown') or d['result'] not in ('win','loss','unknown'):raise ValueError('Invalid draft plan/result')
    d['notes']=text(d['notes'],2000)
    return d

def blank_register():
    return {'actualBring':[],'actualLead':[],'turns':[],'date':'','rank':'','matchType':'unknown','mvp':None,'archetype':'','comment':'','rivalBack':[],'rivalObservations':[],'outcomeCause':'','outcomeCause2':'','feedbackDraft':blank_feedback()}

def text(value,limit=100):
    if not isinstance(value,str) or len(value)>limit:raise ValueError('Invalid register text')
    return value.strip()

def slot(value,optional=False):
    if optional and value is None:return None
    if type(value) is not int or not 1<=value<=6:raise ValueError('Invalid battle slot')
    return value

def flag(value):
    if value is not None and type(value) is not bool:raise ValueError('Invalid observation flag')
    return value

def selection(value,size):
    if not isinstance(value,list) or len(value) not in (0,size):raise ValueError('Incomplete actual selection')
    result=[slot(v) for v in value]
    if len(set(result))!=len(result):raise ValueError('Duplicate actual slot')
    return result

def actor(raw,allowed):
    if not isinstance(raw,dict) or set(raw)-ACTOR_KEYS:raise ValueError('Unexpected actor fields')
    s=slot(raw.get('slot'))
    if s not in allowed:raise ValueError('Actor outside confirmed roster')
    kind=raw.get('actionType','unknown')
    if kind not in ('unknown','move','switch','none'):raise ValueError('Invalid action type')
    a={'slot':s,'actionType':kind,**{k:text(raw.get(k,'')) for k in ACTOR_TEXT},
       **{k:flag(raw.get(k)) for k in ACTOR_FLAGS},'switchTo':slot(raw.get('switchTo'),True)}
    reason=raw.get('noActionReason','unknown')
    if reason not in ('unknown','ko','flinch','sleep','paralysis','freeze','other'):raise ValueError('Invalid no-action reason')
    a['noActionReason']=reason
    order=raw.get('order')
    if order is not None and (type(order) is not int or not 1<=order<=12):raise ValueError('Invalid action order')
    a['order']=order
    ref=raw.get('targetRef')
    if ref is not None and (not isinstance(ref,str) or len(ref)!=2 or ref[0] not in 'or' or ref[1] not in '123456' or kind!='move'):raise ValueError('Invalid observed target reference')
    a['targetRef']=ref
    if a['move'] and kind!='move' or a['switchTo'] is not None and kind!='switch' or reason!='unknown' and kind!='none':
        raise ValueError('Conflicting observed action fields')
    if a['switchTo'] is not None and (a['switchTo']==s or a['switchTo'] not in allowed):raise ValueError('Invalid observed switch')
    if a['megaForm'] and a['mega'] is not True:raise ValueError('Mega form requires explicit confirmation')
    return a

def normalize_register(raw,preview,live):
    if not isinstance(raw,dict) or set(raw)-DRAFT_KEYS:raise ValueError('Unexpected register fields')
    d=blank_register();d.update(raw)
    d['feedbackDraft']=normalize_feedback_draft(d['feedbackDraft'])
    d['actualBring']=selection(d['actualBring'],4);d['actualLead']=selection(d['actualLead'],2)
    if d['actualBring'] and not set(d['actualLead'])<=set(d['actualBring']):raise ValueError('Actual lead outside Bring')
    own=set(d['actualBring'] or range(1,7));opp=set(range(1,7))
    d['mvp']=slot(d['mvp'],True)
    if d['mvp'] is not None and d['mvp'] not in own:raise ValueError('MVP outside confirmed Bring')
    for k in ('date','rank','archetype'):d[k]=text(d[k],100)
    d['comment']=text(d['comment'],2000)
    for k in ('outcomeCause','outcomeCause2'):
        if d[k] not in OUTCOME_CAUSES:raise ValueError('Invalid outcome cause')
    if not isinstance(d['rivalBack'],list) or len(d['rivalBack'])>2:raise ValueError('Invalid revealed back')
    d['rivalBack']=[slot(v) for v in d['rivalBack']]
    if len(set(d['rivalBack']))!=len(d['rivalBack']) or set(d['rivalBack'])&set(live['reveal']):raise ValueError('Duplicate rival slot')
    if not isinstance(d['rivalObservations'],list) or len(d['rivalObservations'])>6:raise ValueError('Invalid rival observations')
    observations=[];seen=set()
    for raw_obs in d['rivalObservations']:
        if not isinstance(raw_obs,dict) or set(raw_obs)-{'slot','moves','ability','item','mega','megaForm','notes'}:raise ValueError('Invalid rival observation fields')
        s=slot(raw_obs.get('slot'))
        if s in seen:raise ValueError('Duplicate rival observation')
        seen.add(s);moves=raw_obs.get('moves',[])
        if not isinstance(moves,list) or len(moves)>4:raise ValueError('At most four manually observed moves')
        moves=[text(v) for v in moves]
        if any(not v for v in moves) or len({v.casefold() for v in moves})!=len(moves):raise ValueError('Duplicate/empty observed move')
        obs={'slot':s,'moves':moves,'ability':text(raw_obs.get('ability','')),'item':text(raw_obs.get('item','')),
             'mega':flag(raw_obs.get('mega')),'megaForm':text(raw_obs.get('megaForm','')),'notes':text(raw_obs.get('notes',''),500)}
        if obs['megaForm'] and obs['mega'] is not True:raise ValueError('Mega form requires explicit confirmation')
        observations.append(obs)
    d['rivalObservations']=observations
    if d['matchType'] not in ('unknown','ranked','calibration'):raise ValueError('Invalid match type')
    if d['date']:
        from datetime import date
        if date.fromisoformat(d['date']).isoformat()!=d['date']:raise ValueError('Invalid match date')
    turns=d['turns']
    if not isinstance(turns,list) or len(turns)>MAX_TURNS:raise ValueError('Invalid timeline length')
    result=[]
    for i,t in enumerate(turns,1):
        if not isinstance(t,dict) or set(t)-{'turn','our','opp','field','comment'} or type(t.get('turn')) is not int or t['turn']!=i:
            raise ValueError('Invalid turn sequence')
        out={'turn':i,'comment':text(t.get('comment',''),1000)}
        for side,allowed in (('our',own),('opp',opp)):
            rows=t.get(side,[])
            if not isinstance(rows,list) or len(rows)>2:raise ValueError('Too many active actors')
            rows=[actor(a,allowed) for a in rows]
            active={a['slot'] for a in rows}
            if len(active)!=len(rows):raise ValueError('Duplicate active actor')
            if any(a['switchTo'] in active for a in rows):raise ValueError('Switch target already active')
            if any(a['targetRef'] and a['targetRef'][0]=='o' and int(a['targetRef'][1]) not in own for a in rows):raise ValueError('Target outside confirmed own Bring')
            if i==1 and side=='our' and d['actualLead'] and not active<=set(d['actualLead']):
                raise ValueError('T1 actor outside confirmed actual lead')
            if i==1 and side=='opp' and not active<=set(live['reveal']):
                raise ValueError('T1 rival outside recorded reveal')
            out[side]=rows
        field=t.get('field',{})
        if not isinstance(field,dict) or set(field)-set(FIELD_FLAGS)-set(FIELD_TEXT):raise ValueError('Unexpected field observation')
        out['field']={**{k:flag(field.get(k)) for k in FIELD_FLAGS},**{k:text(field.get(k,'')) for k in FIELD_TEXT}}
        result.append(out)
    d['turns']=result
    return d

def opponent_facts(draft,preview):
    # Preserve chronology and conflicts. Attempted moves do not become used
    # moves, unknown flags do not become false, no legal-pool inference.
    out=[]
    for obs in draft.get('rivalObservations',[]):
        facts={k:v for k,v in obs.items() if k!='slot' and v not in ('',[],None)}
        if facts:out.append({'source':'manual','turn':None,'slot':obs['slot'],'name':preview['input']['rivals'][obs['slot']-1],**facts})
    for t in draft['turns']:
        for a in t['opp']:
            facts={k:a[k] for k in ('move','attemptedMove','ability','item','megaForm') if a[k]}
            facts.update({k:a[k] for k in ACTOR_FLAGS if a[k] is not None})
            if a['switchTo'] is not None:facts['switchTo']=a['switchTo']
            if facts:out.append({'source':'timeline','turn':t['turn'],'slot':a['slot'],'name':preview['input']['rivals'][a['slot']-1],**facts})
    return out

def selection_conflicts(draft,live):
    bring=bool(draft['actualBring']) and set(draft['actualBring'])!=set(live['bring'])
    lead=bool(draft['actualLead']) and set(draft['actualLead'])!=set(live['lead'])
    return {'bring':bring,'lead':lead}

def validate_feedback_context(draft,live,feedback):
    c=selection_conflicts(draft,live)
    if c['bring'] and feedback['selection']!='unknown' or (c['bring'] or c['lead']) and (
       feedback['lead']!='unknown' or feedback['turn']!='unknown' or feedback['plan'] not in ('own','unknown') or feedback['adherence']=='yes'):
        raise ValueError('Actual selection differs from recorded Live; leave conflicting attribution unknown')


def action_comparison(draft,live):
    """Strict descriptive comparison, never a feedback label or rank input.

    Stable actor IDs (o1..o6) identify the own roster slot. Move names
    compare case-insensitively without guessing aliases. Target labels
    alone cannot verify side/slot identity, so remain unverified when a
    specific target is expected. Switch replacement IDs are exact.
    """
    if not draft['turns']:return {}
    observed={a['slot']:a for a in draft['turns'][0]['our']}
    out={}
    for label,key in (('primary','best'),('alternative','alternative')):
        plan=live['read'].get(key)
        if not isinstance(plan,dict) or not isinstance(plan.get('actions'),list):continue
        rows=[]
        for expected in plan['actions']:
            if not isinstance(expected,dict):continue
            identity=expected.get('actor','')
            if not isinstance(identity,str) or len(identity)!=2 or identity[0]!='o' or identity[1] not in '123456':continue
            a=observed.get(int(identity[1]));kind=expected.get('kind')
            # Engine kinds classify mechanics; Register kinds classify execution.
            # Unavailable is not a voluntarily selected move.
            if kind!='switch' and kind!='unavailable' and isinstance(expected.get('moveName'),str) and expected['moveName']:kind='move'
            status,reason='unknown','Sin acción observada'
            if a and a['actionType']!='unknown':
                if kind=='unavailable':reason='Plan sin acción disponible; adherencia no evaluable'
                elif a['actionType']!=kind:status,reason='mismatch','Tipo de acción distinto'
                elif kind=='switch':
                    if a['switchTo'] is not None:
                        status='matched' if expected.get('replacement')=='o'+str(a['switchTo']) else 'mismatch'
                        reason='Identidad del reemplazo coincide' if status=='matched' else 'Reemplazo distinto'
                elif kind=='move' and a['move']:
                    name=expected.get('moveName')
                    if not isinstance(name,str):reason='Movimiento esperado no identificado'
                    elif a['move'].strip().casefold()!=name.strip().casefold():status,reason='mismatch','Movimiento ejecutado distinto'
                    elif expected.get('target'):
                        if a.get('targetRef'):
                            status='matched' if a['targetRef']==expected['target'] else 'mismatch'
                            reason='Movimiento y objetivo exacto coinciden' if status=='matched' else 'Objetivo por lado/slot distinto'
                        elif a['target'] and expected.get('targetName') and a['target'].strip().casefold()!=str(expected['targetName']).strip().casefold():status,reason='mismatch','Etiqueta de objetivo distinta'
                        else:reason='Movimiento coincide; objetivo exacto sin verificar'
                    else:status,reason='matched','Movimiento coincide; sin objetivo específico en el plan'
                    if status=='matched' and expected.get('replacement'):
                        # Timeline does not record a move's pivot destination. Do not
                        # certify the complete plan from just the move and target.
                        status,reason='unknown','Movimiento coincide; destino del pivot sin verificar'
            rows.append({'actor':identity,'status':status,'reason':reason})
        if rows:out[label]={'actions':rows,**{k:sum(r['status']==k for r in rows) for k in ('matched','mismatch','unknown')}}
    return out


def feedback_observation_quality(draft,live,feedback):
    """Separate corroboration from declared feedback; never rewrite labels.

    Unknown or interrupted execution is not proof the player chose a
    different plan. Explicit alternative executed actions or confirmed
    roster differences are contradictions. Missing data stays unknown.
    """
    result={k:'unconfirmed' for k in ('selection','lead','turn')}
    if not draft:return result
    conflicts=selection_conflicts(draft,live)
    if draft.get('actualBring'):
        result['selection']='contradicted' if conflicts['bring'] else 'confirmed'
    if conflicts['bring'] or conflicts['lead']:result['lead']='contradicted'
    elif draft.get('actualBring') and draft.get('actualLead'):result['lead']='confirmed'
    if result['lead']=='contradicted':
        result['turn']='contradicted';return result
    if feedback.get('plan') not in ('primary','alternative') or not draft.get('turns'):return result
    comparison=action_comparison(draft,live).get(feedback['plan'])
    if not comparison:return result
    observed={a['slot']:a for a in draft['turns'][0]['our']}
    for row in comparison['actions']:
        actual=observed.get(int(row['actor'][1]))
        # A move stopped by flinch, KO, sleep etc. does not establish
        # that a different action was selected, even if execution differed.
        if row['status']=='mismatch' and actual and actual['actionType'] in ('move','switch'):
            result['turn']='contradicted';return result
    if comparison['matched']==2 and len(comparison['actions'])==2 and result['lead']=='confirmed':
        result['turn']='confirmed'
    return result
