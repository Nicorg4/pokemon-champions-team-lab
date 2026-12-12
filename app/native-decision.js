'use strict';
// Worker-owned operation. Input edits invalidate the entire preview;
 // reveal is a separate, explicitly locked request.
let nativeDecisionWorker=null,nativeDecisionSerial=0,nativeAnalysis=null,nativeLive=null,nativeRivalDraft=null,nativeDecisionReady=false,nativeDecisionBusy=false,nativeDecisionInput=null;
let nativeReserveLive=null,nativeQuartetComparison=null,nativeT2=null,nativeChallenge=null,nativeRefined=null,nativeThreatAudit=null,nativeThreatShadow=null;
let nativePriorOpponent=null,nativePriorReceipt=null,nativePreviewChallenge=null,nativePreviewChallengeClosed=false;
let nativeJournalEnabled=false,nativeTrialEnabled=false,nativeRecordedId=null,nativeRevealStarted=false,nativeRevealRecorded=false,nativeFeedbackRecorded=false,nativeSaving=false;
const nativeDecisionEl=id=>$('native-'+id);
const nativeUnifiedRevision=r=>['native-decision-m23-v1','native-decision-m31-v1'].includes(r);
const nativeUnified=()=>nativeUnifiedRevision(nativeDecisionInput?.engineRevision);
const nativeM31=()=>nativeDecisionInput?.engineRevision==='native-decision-m31-v1';
function initNativeDecisionUI({journal=false,trial=false}={}){
 if(nativeDecisionReady)return;
 const root=nativeDecisionEl('rivals');
 for(let i=0;i<6;i++)nativeSelect(root,'Rival '+(i+1),'native-rival-'+i,nativeLists.species.map(s=>s.name));
 const live=nativeDecisionEl('live-inputs');
 nativeSelect(live,'Cuarteto usado','native-bring-row',[]);
 nativeSelect(live,'Lead propio 1','native-own-lead-1',[]);nativeSelect(live,'Lead propio 2','native-own-lead-2',[]);
 nativeSelect(live,'Mega inicial','native-live-mega',[]);
 nativeSelect(live,'Lead rival 1','native-reveal-1',[]);nativeSelect(live,'Lead rival 2','native-reveal-2',[]);
 nativeDecisionEl('bring-row').onchange=updateNativeLiveSelection;
 nativeDecisionEl('own-lead-1').onchange=updateNativeMega;
 nativeDecisionEl('own-lead-2').onchange=updateNativeMega;
 live.addEventListener('change',()=>{
  if(nativeRevealRecorded)return;
  if(['reveal-1','reveal-2'].some(id=>Number(nativeDecisionEl(id).value)))nativePreviewChallengeClosed=true;
  nativeLive=null;clearNativeReserveResult();
  nativeDecisionEl('live-result').textContent='Selección o reveal modificado. Volvé a adaptar antes de registrar.';
  syncNativeControls();
 });
 nativeDecisionReady=true;nativeDecisionEl('decision').hidden=false;nativeJournalEnabled=!!journal;nativeTrialEnabled=!!trial;
 if(nativeJournalEnabled){initNativeJournalUI();refreshNativeJournal();}
}
function nativeBusy(value){
 nativeDecisionBusy=value;nativeDecisionEl('analyze').disabled=value;nativeDecisionEl('cancel').disabled=!value;
 nativeDecisionEl('adapt').disabled=value||!nativeAnalysis?.top||nativeSaving;syncNativeControls();
}
function invalidateNativeDecision(){
 if(!nativeDecisionReady)return;
 const had=nativeAnalysis||nativeDecisionWorker;
 if(nativeDecisionWorker)nativeDecisionWorker.terminate();
 nativeDecisionWorker=null;nativeAnalysis=null;nativeLive=null;clearNativeReserveResult();nativeQuartetComparison=null;clearNativeRefinement();nativeDecisionEl('quartet-result').replaceChildren();nativeDecisionInput=null;nativeDecisionSerial++;
 nativeRecordedId=null;nativePriorOpponent=null;nativePriorReceipt=null;nativePreviewChallenge=null;nativePreviewChallengeClosed=false;nativeDecisionEl('preview-challenge-result').replaceChildren();nativeRevealStarted=false;nativeRevealRecorded=false;nativeFeedbackRecorded=false;nativeSaving=false;
 if(typeof registerUnmount==='function')registerUnmount($('native-register-live'));
 if(typeof registerUnbindFeedback==='function')registerUnbindFeedback($('native-feedback-panel'));
 if(nativeJournalEnabled){for(const id of ['selection','lead','turn','plan','adherence','result'])nativeDecisionEl('feedback-'+id).value='unknown';nativeDecisionEl('feedback-notes').value='';}
 for(const id of ['journal-status','prior-evidence','feedback-status','live-evidence'])nativeDecisionEl(id).replaceChildren();
 nativeDecisionEl('analysis-result').hidden=true;nativeDecisionEl('live-result').replaceChildren();nativeBusy(false);
 delete nativeDecisionEl('analysis-status').dataset.performance;nativeDecisionEl('analysis-status').removeAttribute('title');
 if(had)nativeDecisionEl('analysis-status').textContent='Entradas modificadas. Ejecutá un nuevo Analyze.';
 if(typeof trialAnalysisInvalidated==='function')trialAnalysisInvalidated();
}
nativeDecisionEl('rivals').addEventListener('change',()=>{
 if(nativeRivalDraft){nativeRivalDraft=null;nativeDecisionEl('rival-status').textContent='Preview editado: se quitó el draft rival anterior.';}
 invalidateNativeDecision();
});
nativeDecisionEl('apply-preview').onclick=()=>{
 const status=nativeDecisionEl('paste-status');
 try{
  if(!nativeKnowledge||nativeSaving||nativeDecisionBusy)throw Error('Finalizá la operación actual.');
  const raw=nativeDecisionEl('rival-paste').value.trim();
  const names=raw.split(/[,\n]+/).map(x=>x.trim()).filter(Boolean);
  if(names.length!==6)throw Error('Ingresá exactamente seis nombres.');
  const available=new Map(nativeLists.species.map(x=>[x.name.toLowerCase(),x.name]));
  const resolved=names.map(n=>{const exact=available.get(n.toLowerCase());if(!exact)throw Error('Identidad no seleccionable: '+n);return exact;});
  nativeKnowledge.previewFacts(resolved);
  resolved.forEach((x,i)=>nativeDecisionEl('rival-'+i).value=x);
  nativeRivalDraft=null;nativeDecisionEl('rival-status').textContent='Solo identidades; se quitó cualquier draft rival anterior.';
  invalidateNativeDecision();status.textContent='Seis rivales cargados.';
 }catch(e){status.textContent=e.message;}
};
nativeDecisionEl('next-match').onclick=()=>{
 if(nativeSaving||nativeDecisionBusy)return;
 if(typeof registerCanLeave==='function'&&!registerCanLeave(nativeRecordedId))return;
 invalidateNativeDecision();nativeRivalDraft=null;
 for(let i=0;i<6;i++)nativeDecisionEl('rival-'+i).value='';
 nativeDecisionEl('rival-paste').value='';nativeDecisionEl('paste-status').textContent='';
 nativeDecisionEl('rival-status').textContent='Solo identidades; builds rivales desconocidas.';
 nativeDecisionEl('analysis-status').textContent='Nueva partida. Equipo y regulación conservados; solo los registros previamente guardados permanecen en el historial.';
};
nativeDecisionEl('season').addEventListener('input',invalidateNativeDecision);
nativeDecisionEl('workers').onchange=invalidateNativeDecision;
nativeDecisionEl('engine-revision').onchange=()=>{invalidateNativeDecision();const revision=nativeDecisionEl('engine-revision').value;nativeDecisionEl('engine-description').textContent=revision==='native-decision-m31-v1'?'M31 integrado · opt-in experimental, Bring/Lead y T1 evaluados con hipótesis mixtas. Conserva M23 si no demuestra mejora de búsqueda. Mayor tiempo de Analyze; journal separado.':revision==='native-decision-m23-v1'?'M23: reservas y refinamiento automáticos, Live ampliado, journal propio por revisión. Experimental; dos workers recomendados en Trial. Puede superar 8 s.':'Control M16: diagnóstico de reservas y refinamiento opcionales.';};
nativeDecisionEl('rival-clear').onclick=()=>{
 nativeRivalDraft=null;nativeDecisionEl('rival-status').textContent='Solo identidades; builds rivales desconocidas.';invalidateNativeDecision();
};
nativeDecisionEl('rival-draft').onchange=async()=>{
 try{
  const f=nativeDecisionEl('rival-draft').files[0];if(!f)return;
  if(f.size>65536)throw Error('Draft rival demasiado grande');
  const r=nativeKnowledge.canonicalDraft(nativeImportShape(JSON.parse(await f.text()))).draft;
  if(nativeKnowledge.auditTeam(r).projectionCheck!=='pass')throw Error('Draft rival no pasa la auditoría proyectada');
  nativeRivalDraft=r;
  r.members.forEach((m,i)=>nativeDecisionEl('rival-'+i).value=m.name);
  nativeDecisionEl('rival-status').textContent='Draft rival aportado por el usuario; no equivale a información revelada.';
  invalidateNativeDecision();
 }catch(e){nativeDecisionEl('rival-status').textContent=e.message;}finally{nativeDecisionEl('rival-draft').value='';}
};
function slotName(slot){return nativeAnalysis?.roster.find(m=>m.slot===slot)?.name??String(slot);}
function namesFor(slots){return slots.map(slotName).join(' / ');}
function number(x){return typeof x==='number'?x.toFixed(3):'—';}
function renderPlan(root,title,plan){
 const card=element('article');card.className='native-plan-card';root.append(card);
 card.append(element('h3',title));
 if(!plan){card.append(element('p','Sin plan dentro del alcance modelado.'));return;}
 const actions=element('div');actions.className='native-plan-actions';card.append(actions);
 for(const a of plan.actions){const action=element('div');action.className='native-plan-action';action.append(element('small',a.name),element('strong',a.moveName),element('span',[a.targetName?'→ '+a.targetName:'',a.replacementName?'Entra '+a.replacementName:''].filter(Boolean).join(' · ')));actions.append(action);}
 const details=element('details');details.append(element('summary','Diagnóstico · tablero y acciones en la peor rama'),element('p','Peor rama '+number(plan.worst)+' · media de ramas '+number(plan.mean)+' · '+plan.branches+' ramas'));
 const w=plan.worstCase;
 if(w){
  details.append(element('p','Hipótesis: '+w.scenario));
  for(const a of w.opponent)details.append(element('p','Rival · '+a.name+' · '+a.moveName+(a.targetName?' → '+a.targetName:'')+(a.replacementName?' · entra '+a.replacementName:'')));
  for(const a of w.board.actors)details.append(element('p',a.name+' · '+a.hp+'/'+a.maxHP+' HP · '+JSON.stringify(a.stages)+(a.status?' · '+a.status:'')));
  for(const a of w.board.reserves??[])details.append(element('p','Reserva · '+a.name+' · '+a.hp+'/'+a.maxHP+' HP'));
  details.append(element('p','Campo: '+JSON.stringify(w.board.field)));
  for(const e of w.trace)details.append(element('p',e.type+' · '+[e.actor,e.from,e.to,e.move,e.reason,e.amount].filter(x=>x!==undefined&&x!==null).join(' · ')));
 }
 card.append(details);
}
function renderModelEvidence(root,r){
 if(!r)return;
 const d=element('details');d.className='native-model-evidence';d.append(element('summary','Cobertura del modelo · independiente del historial'));
 if(r.error){d.append(element('p','Diagnóstico no disponible: '+r.error));root.append(d);return;}
 const ratio=(label,x)=>{if(x)d.append(element('p',label+' · '+x.covered+'/'+x.total));};
 if(r.phase==='preview'){
  ratio('Cuartetos representados',r.quartetCandidates);
  d.append(element('p','Pares visibles con plan '+r.pairs.withPlan+'/'+r.pairs.expected+' · cobertura completa dentro del modelo '+r.pairs.complete+'/'+r.pairs.expected+'.'));
  if(r.pairs.invalid||r.pairs.duplicates)d.append(element('p','Advertencia: identidades de pares duplicadas o inválidas.'));
  if(r.comparison){d.append(element('p','Finalistas mixtos completos '+r.comparison.completeFinalists+'/'+r.comparison.comparedFinalists));ratio('Pares fit del finalista seleccionado',r.comparison.selectedFitPairs);ratio('Pares reservados del contraste interno',r.comparison.heldPairs);}
 }else{
  d.append(element('p',r.primaryPresent?'Plan principal disponible dentro del modelo.':'Sin plan principal completo.'));
  ratio('Hipótesis evaluables',r.hypotheses);ratio('Respuestas muestreadas',r.sampledResponses);ratio('Planes conjuntos evaluados',r.jointPlans);
  ratio('Respuestas reservadas del contraste M23',r.comparison?.heldResponses);
  ratio('Hipótesis fit del contraste mixto',r.comparison?.fitHypotheses);
  if(r.comparison?.accuracyPreferredKey&&r.comparison.accuracyPreferredKey!==r.comparison.primaryKey)d.append(element('p','La sensibilidad a precisión favorece otro plan; no altera el ranking.'));
 }
 const c=r.comparison;
 if(c?.rawChallengerHeldDelta)d.append(element('p','Δ reservado del challenger bruto vs control (no necesariamente seleccionado): '+number(c.rawChallengerHeldDelta.worst)+' / '+number(c.rawChallengerHeldDelta.mean)));
 if(c?.selectedVsControlHeldDelta)d.append(element('p','Δ reservado de la propuesta seleccionada vs control: '+number(c.selectedVsControlHeldDelta.worst)+' / '+number(c.selectedVsControlHeldDelta.mean)));
 if(c?.selectedVsBaselineHeldWorstDelta!=null)d.append(element('p','Δ peor caso reservado vs baseline M23: '+number(c.selectedVsBaselineHeldWorstDelta)));
 for(const a of r.selectedCapabilities)d.append(element('p',a.name+' · '+a.supported+' moves soportados, '+a.unsupported+' excluidos · habilidad '+a.ability+' · item '+a.item));
 d.append(element('small','Cobertura no es confianza calibrada, frecuencia rival ni probabilidad de victoria. Hipótesis/holdout internos y mecánicas parciales; sin datos históricos.'));
 root.append(d);
}
function renderNativeAnalysis(p,ms,timing,model=null){
 const root=nativeDecisionEl('analysis-result');root.hidden=false;
 nativeDecisionEl('selection').replaceChildren();
 nativeDecisionEl('ranking').replaceChildren();
 nativeDecisionEl('preview-reads').replaceChildren();
 nativeDecisionEl('analysis-warnings').replaceChildren();
 nativeDecisionEl('live-result').replaceChildren();
 if(!p.top){nativeDecisionEl('selection').append(element('strong','Sin plan soportado. Revisá las capacidades excluidas.'));}
 else{
  const top=p.top,box=nativeDecisionEl('selection');
  box.append(element('p','Revisión · '+p.revision),element('strong','Bring 4 · '+namesFor(top.bring)),element('p','Lead · '+namesFor(top.lead)),element('p','Mega inicial · '+(top.mega?slotName(top.mega):'sin Mega inicial')),
   element('p','Reservas · '+namesFor(top.reserve)),element('p','Cobertura de hipótesis '+(top.coverage*100).toFixed(1)+'% · '+top.groupCount+' pares visibles. No es probabilidad de victoria.'));
  if(p.candidatePolicy){const c=p.candidatePolicy;box.append(element('strong','M31 integrado · finalista M23 #'+c.selectedControlRank),element('p','Control M23: '+namesFor(c.controlTop.bring)+' · Lead '+namesFor(c.controlTop.lead)),element('p','Gate: '+c.reason+' · T1 preview: '+c.previewPlanSource+' · scores de tabla: M23 control.'));if(c.validation?.complete)box.append(element('p','Validación reservada (no selecciona) · Δ peor '+number(c.validation.deltaWorst)+' / Δ media '+number(c.validation.deltaMeanPairWorst)));}
  if(p.comparison)box.append(element('p','Control M16 · '+namesFor(p.comparison.baselineTop.bring)+' · lead '+namesFor(p.comparison.baselineTop.lead)),element('p','Refinamiento automático del cuarteto ganador; '+p.comparison.refinedModes+' modos evaluados.'));
  for(const row of p.ranking){const tr=element('tr');for(const v of [row.rank,namesFor(row.bring),namesFor(row.lead),row.mega?slotName(row.mega):'—',number(row.lowerQuartile),number(row.score),(row.coverage*100).toFixed(1)+'%'])tr.append(element('td',v));nativeDecisionEl('ranking').append(tr);}
  const readRoot=nativeDecisionEl('preview-reads'),choices=top.reads.map((r,i)=>({value:String(i),label:r.leadSlots.map(s=>p.rivals[s-1]).join(' + ')}));
  const picker=nativeSelect(readRoot,'Hipótesis de lead visible','native-read-picker',choices,String(top.reads.indexOf([...top.reads].filter(r=>r.best).sort((a,b)=>a.best.worst-b.best.worst)[0])));
  const read=element('div');readRoot.append(read);
  function show(){read.replaceChildren();const r=top.reads[Number(picker.value)];if(!r)return;
   renderPlan(read,nativeUnified()?'T1 condicionado · búsqueda de preview':'T1 principal condicionado',r.best);renderPlan(read,'Alternativa',r.alternative);
   if(r.excluded?.length)read.append(element('p','Hipótesis excluidas: '+r.excluded.map(x=>x.reason).join(' / ')));}
  picker.onchange=show;show();
  options(nativeDecisionEl('bring-row'),p.ranking.map((r,i)=>({value:String(i),label:'#'+r.rank+' '+namesFor(r.bring)})));
  nativeDecisionEl('bring-row').value='0';updateNativeLiveSelection();
  for(const id of ['reveal-1','reveal-2'])options(nativeDecisionEl(id),p.rivals.map((n,i)=>({value:String(i+1),label:n})),true);
 }
 const warnings=nativeDecisionEl('analysis-warnings');renderModelEvidence(warnings,model);for(const w of p.warnings)warnings.append(element('p',w));
 for(const c of p.coverage)warnings.append(element('p',c.name+' · movimientos soportados '+c.supported.join(' / ')+' · excluidos '+c.unsupported.map(x=>x.id+' ('+x.reason+')').join(' / ')+' · habilidad '+c.ability+' · item '+c.item));
 const status=nativeDecisionEl('analysis-status');status.textContent='Analyze nativo: '+p.ranking.length+'/15 cuartetos · '+p.metrics.branches+' ramas · '+(ms/1000).toFixed(2)+' s · experimental.';
 if(timing){status.dataset.performance=JSON.stringify(timing);status.title='Preparación '+(timing.setupMs/1000).toFixed(2)+' s · Control '+(timing.controlMs/1000).toFixed(2)+' s · Mixto/cierre '+(timing.mixedMs/1000).toFixed(2)+' s · '+timing.workers+' workers';}else{delete status.dataset.performance;status.removeAttribute('title');}
 nativeBusy(false);
 if(typeof trialAnalysisComplete==='function')trialAnalysisComplete(p);
}
function updateNativeLiveSelection(){
 const row=nativeAnalysis?.ranking[Number(nativeDecisionEl('bring-row').value)];if(!row)return;
 for(const id of ['own-lead-1','own-lead-2'])options(nativeDecisionEl(id),row.bring.map(s=>({value:String(s),label:slotName(s)})));
 nativeDecisionEl('own-lead-1').value=String(row.lead[0]);nativeDecisionEl('own-lead-2').value=String(row.lead[1]);updateNativeMega(row.mega);
}
function updateNativeMega(selected=null){
 if(typeof selected!=='number')selected=null;
 const slots=['own-lead-1','own-lead-2'].map(id=>Number(nativeDecisionEl(id).value));
 const choices=nativeAnalysis.roster.filter(m=>slots.includes(m.slot)&&m.mega).map(m=>({value:String(m.slot),label:m.mega}));
 options(nativeDecisionEl('live-mega'),[{value:'0',label:'Sin Mega inicial'},...choices]);
 nativeDecisionEl('live-mega').value=selected&&slots.includes(selected)?String(selected):'0';
}
nativeDecisionEl('analyze').onclick=()=>{
 if(nativeDraftBusy||nativeDecisionBusy||nativeSaving)return;
 try{
  const draft=nativeDraft(),rivals=Array.from({length:6},(_,i)=>nativeDecisionEl('rival-'+i).value),season=nativeDecisionEl('season').value.trim();
  if(!season)throw Error('Ingresá una Season explícita.');
  if(nativeKnowledge.auditTeam(draft).projectionCheck!=='pass')throw Error('Auditá y completá las seis builds primero.');
  nativeKnowledge.previewFacts(rivals);
  if(nativeRivalDraft&&nativeRivalDraft.members.some((m,i)=>m.name!==rivals[i]))throw Error('El draft rival no coincide. Quitalo o corregí el preview.');
  invalidateNativeDecision();nativeDecisionInput={draft,rivals,rivalDraft:nativeRivalDraft,season,regulation:'M-D',engineRevision:nativeDecisionEl('engine-revision').value,execution:{workers:nativeUnifiedRevision(nativeDecisionEl('engine-revision').value)?Number(nativeDecisionEl('workers').value):0},decisionTimestamp:new Date().toISOString(),catalogSha256:nativeCatalogPayload.sha256};
  startNativeDecisionWorker(nativeDecisionInput);
 }catch(e){nativeDecisionEl('analysis-status').textContent=e.message;nativeBusy(false);}
};
function nativeCanonical(value){
 if(Array.isArray(value))return value.map(nativeCanonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,nativeCanonical(value[k])]));
 return value;
}
function nativeSemanticEqual(a,b){
 const omitMetrics=x=>{const {metrics,...semantic}=x;return nativeCanonical(semantic);};
 return JSON.stringify(omitMetrics(a))===JSON.stringify(omitMetrics(b));
}
function startNativeDecisionWorker(input,resume=null){
 const worker=new Worker('/native-decision-worker.mjs',{type:'module'});nativeDecisionWorker=worker;nativeBusy(true);
 nativeDecisionEl('analysis-status').textContent=resume?'Revalidando preview guardado…':'Preparando escenarios…';const id=++nativeDecisionSerial;
 worker.onmessage=async event=>{
   if(worker!==nativeDecisionWorker||event.data.requestId!==nativeDecisionSerial)return;
   const m=event.data;
   if(m.kind==='progress')nativeDecisionEl('analysis-status').textContent=({base:'Leads iniciales',quartets:'Cuartetos con reservas',refine:'Refinando lead',mixed:'M31 · comparando finalistas'}[m.progress.phase]??'Leads')+' '+m.progress.completed+'/'+m.progress.total+' · '+m.progress.branches+' ramas…';
   if(m.kind==='error'){if(resume)invalidateNativeDecision();nativeDecisionEl('analysis-status').textContent=m.error;nativeBusy(false);}
   if(m.kind==='analysis'){
    if(resume){
     try{
      if(!nativeSemanticEqual(m.result,resume.preview))throw Error('El motor actual no reproduce el preview guardado. No se habilita Live.');
      const latest=await api('native/journal/detail',{id:resume.id});
      if(worker!==nativeDecisionWorker||m.requestId!==nativeDecisionSerial)return;
      if(latest.events.preview.sha256!==resume.sha256||latest.events.reveal||latest.events.feedback)throw Error('La sesión cambió. Revisá el historial actualizado.');
      nativeRecordedId=resume.id;nativePriorReceipt={previewId:resume.id,previewSha256:latest.events.preview.sha256,cutoff:latest.events.preview.availableAt};nativeAnalysis=resume.preview;renderNativeAnalysis(nativeAnalysis,m.elapsedMs,m.timing,m.modelEvidence);renderThreatCoverage(m.threatCoverage);
      nativeDecisionEl('journal-status').textContent='Preview registrado · recuperado sin reescritura · '+latest.events.preview.availableAt;
      const recoveredSerial=nativeDecisionSerial;
      try{const evidence=await api('native/journal/evidence',{id:resume.id});if(recoveredSerial===nativeDecisionSerial&&nativeRecordedId===resume.id){renderPriorEvidence(evidence);await renderPriorOpponentObservations(resume.id,recoveredSerial);await renderLearningShadow(resume.id,'preview',recoveredSerial);}}catch(e){if(recoveredSerial===nativeDecisionSerial)nativeDecisionEl('prior-evidence').textContent='Evidencia previa no disponible: '+e.message;}
     }catch(e){if(worker!==nativeDecisionWorker)return;invalidateNativeDecision();nativeDecisionEl('analysis-status').textContent=e.message;}
    }else{nativeAnalysis=m.result;renderNativeAnalysis(m.result,m.elapsedMs,m.timing,m.modelEvidence);renderThreatCoverage(m.threatCoverage);}
   }
   if(m.kind==='quartet-progress')nativeDecisionEl('quartet-result').textContent='Cuartetos '+m.progress.completed+'/'+m.progress.total+' · '+m.progress.branches+' ramas…';
   if(m.kind==='quartet-comparison'){nativeQuartetComparison=m.result;renderNativeQuartets(m.result,m.elapsedMs);nativeBusy(false);}
   if(m.kind==='refine-progress')nativeDecisionEl('refine-result').textContent='Leads/Mega '+m.progress.completed+'/'+m.progress.total+' · '+m.progress.branches+' ramas…';
   if(m.kind==='refined-quartet'){nativeRefined=m.result;renderNativeRefinement(m.result,m.elapsedMs);nativeBusy(false);}
   if(m.kind==='preview-challenge-progress')nativeDecisionEl('preview-challenge-result').textContent='Comparando '+m.progress.completed+'/'+m.progress.total+' pares/finalistas · '+m.progress.branches+' ramas…';
   if(m.kind==='preview-challenge'){nativePreviewChallenge=m.result;renderPreviewChallenge(m.result,m.elapsedMs);nativeBusy(false);}
   if(m.kind==='preview-challenge-error'){nativeDecisionEl('preview-challenge-result').textContent=m.error;nativeBusy(false);}
   if(m.kind==='threat-audit'){nativeThreatAudit=m.result;renderThreatAudit(m.result,m.elapsedMs);nativeBusy(false);}
   if(m.kind==='threat-audit-error'){nativeDecisionEl('threat-result').textContent=m.error;nativeBusy(false);}
   if(m.kind==='threat-shadow'){nativeThreatShadow=m.result;renderThreatShadow(m.result,m.elapsedMs);nativeBusy(false);}
   if(m.kind==='threat-shadow-error'){nativeDecisionEl('threat-shadow-result').textContent=m.error;nativeBusy(false);}
   if(m.kind==='opening-challenge'){nativeChallenge=m.result;renderOpeningChallenge(m.result,m.elapsedMs);nativeBusy(false);}
   if(m.kind==='two-turn'){nativeT2=m.result;renderNativeT2(m.result,m.elapsedMs);nativeBusy(false);}
   if(m.kind==='reserve-live'){
    nativeReserveLive=m.result;const root=nativeDecisionEl('reserve-result');root.replaceChildren(element('p',m.result.scope.scenarioCount+' hipótesis con reservas · '+m.result.metrics.branches+' ramas · '+(m.elapsedMs/1000).toFixed(2)+' s'));
    renderPlan(root,'T1 con reservas · principal',m.result.read.best);renderPlan(root,'T1 con reservas · alternativa',m.result.read.alternative);
    for(const w of m.result.warnings)root.append(element('p',w));nativeBusy(false);
   }
   if(m.kind==='live'){
    nativeLive=m.result;const root=nativeDecisionEl('live-result');root.replaceChildren(element('p','Reveal · '+m.result.reveal.map(s=>nativeAnalysis.rivals[s-1]).join(' + ')+' · '+(m.elapsedMs/1000).toFixed(2)+' s'));
    renderPlan(root,'T1 principal adaptado',m.result.read.best);renderPlan(root,'Alternativa adaptada',m.result.read.alternative);
    if(m.result.comparison){const c=m.result.comparison;
     root.append(element('p','M23 · diferencia frente a M19 reevaluado '+number(c.delta)+' · cobertura '+(100*m.result.read.coverage).toFixed(1)+'%'));
     if(c.holdout?.sampled&&c.holdout.delta<0){const warning=element('p','Advertencia: el plan candidato fue menos robusto que M19 en respuestas omitidas. Revisá ambos planes; no es evidencia de una derrota real.');warning.className='native-risk-warning';root.append(warning);}
     if(c.diagnostics?.accuracy?.preferredKey&&c.diagnostics.accuracy.preferredKey!==m.result.read.best?.key){const warning=element('p','Advertencia: la precisión base favorece la alternativa. Ranking all-hit sin modificar.');warning.className='native-risk-warning';root.append(warning);}
     const audit=element('details');audit.append(element('summary','Comparación y respuestas no usadas para elegir'));
     if(c.holdout?.sampled)audit.append(element('p','Respuestas omitidas: '+c.holdout.sampled+' · diferencia '+number(c.holdout.delta)+' · no usadas para elegir.'));
     root.append(audit);
     if(c.diagnostics)renderUnifiedDiagnostics(root,c.diagnostics,m.result.read);}
    if(m.result.candidatePolicy)renderIntegratedLive(root,m.result.candidatePolicy);
    renderModelEvidence(root,m.modelEvidence);
    if(m.result.warnings?.length){const warnings=element('details');warnings.append(element('summary','Alcance y limitaciones del plan'));for(const w of m.result.warnings)warnings.append(element('p',w));root.append(warnings);}
    nativeBusy(false);
   }
  };
 worker.onerror=e=>{if(worker!==nativeDecisionWorker)return;if(resume)invalidateNativeDecision();nativeDecisionEl('analysis-status').textContent='Error del worker: '+e.message;nativeBusy(false);};
 const {draft,rivals,rivalDraft,engineRevision,execution}=input;
 const settings=resume?(nativeUnifiedRevision(engineRevision)?resume.preview.scope.settings.baseline:resume.preview.scope.settings):undefined;
 worker.postMessage({kind:'analyze',requestId:id,payload:{priorContext:{season:input.season,regulation:input.regulation,catalogSha256:input.catalogSha256},catalog:nativeCatalogPayload.catalog,draft,rivals,rivalDraft,engineRevision,workers:execution?.workers??0,settings}});
}
function resumeNativePreview(record){
 if(nativeDraftBusy||nativeDecisionBusy||nativeSaving)return;
 const p=record.events.preview,body=p.body,input=JSON.parse(JSON.stringify(body.input));
 try{
  if(record.events.reveal||record.events.feedback)throw Error('Solo se puede reanudar un preview sin reveal registrado.');
  if(input.catalogSha256!==nativeCatalogPayload.sha256)throw Error('El catálogo actual no coincide con el snapshot.');
  if(!['native-decision-m16-v1','native-decision-m23-v1','native-decision-m31-v1'].includes(body.preview.revision))throw Error('Revisión del motor no disponible.');
  if(nativeKnowledge.auditTeam(input.draft).projectionCheck!=='pass')throw Error('La build guardada no pasa la auditoría del catálogo.');
  nativeKnowledge.previewFacts(input.rivals);
  if(typeof confirmTrialDraftReplacement==='function'&&!confirmTrialDraftReplacement())return;
  if(nativeRecordedId&&nativeRecordedId!==p.session&&!window.confirm('Cambiar de sesión conserva los registros guardados; ¿continuar?'))return;
  // Source snapshot is immutable. The editor is a copy, not a new revision.
  nativeDraw(input.draft);if(typeof resetTrialDraftBaseline==='function')resetTrialDraftBaseline(true);
  input.rivals.forEach((name,i)=>nativeDecisionEl('rival-'+i).value=name);
  nativeRivalDraft=input.rivalDraft??null;nativeDecisionEl('rival-status').textContent=nativeRivalDraft?'Draft rival aportado en el snapshot original.':'Solo identidades del snapshot original.';
  nativeDecisionEl('season').value=input.season;nativeDecisionEl('engine-revision').value=body.preview.revision;
  nativeDecisionEl('engine-revision').onchange();nativeDecisionEl('workers').value=String(input.execution?.workers??0);
  if(typeof refreshTrialRivalCards==='function')refreshTrialRivalCards();
  // Existing revisions always include engineRevision except the legacy M16 control.
  input.engineRevision=input.engineRevision??body.preview.revision;
  nativeDecisionInput=input;
  if(typeof showTrialStep==='function')showTrialStep(1);
  startNativeDecisionWorker(input,{id:p.session,sha256:p.sha256,preview:body.preview});
 }catch(e){nativeDecisionEl('review-result').append(element('p',e.message));}
}
nativeDecisionEl('cancel').onclick=()=>{invalidateNativeDecision();nativeDecisionEl('analysis-status').textContent='Analyze cancelado; no se registró una recomendación.';};
nativeDecisionEl('adapt').onclick=()=>{
 try{
  if(nativeTrialEnabled&&nativeUnified()&&!nativeRecordedId)throw Error('Guardá el preview original antes del reveal.');
  if(nativeRevealRecorded||nativeSaving||!nativeDecisionWorker||!nativeAnalysis?.top)throw Error('Ejecutá Analyze primero y finalizá el guardado en curso.');
  const row=nativeAnalysis.ranking[Number(nativeDecisionEl('bring-row').value)],lead=['own-lead-1','own-lead-2'].map(id=>Number(nativeDecisionEl(id).value));
  const reveal=['reveal-1','reveal-2'].map(id=>Number(nativeDecisionEl(id).value));
  if(new Set(lead).size!==2||new Set(reveal).size!==2||reveal.some(x=>!x))throw Error('Elegí dos leads propios y dos rivales distintos.');
  nativeLive=null;clearNativeReserveResult();nativeRevealStarted=true;nativeBusy(true);nativeDecisionEl('live-result').textContent='Simulando el lead revelado…';
  nativeDecisionWorker.postMessage({kind:'adapt',requestId:++nativeDecisionSerial,payload:{reveal,selection:{bring:row.bring,lead,mega:Number(nativeDecisionEl('live-mega').value)||null}}});
 }catch(e){nativeDecisionEl('live-result').textContent=e.message;nativeBusy(false);}
};
nativeDecisionEl('export-analysis').onclick=()=>{
 if(!nativeAnalysis)return;
 downloadLocalJson({format:'team-lab-native-analysis-v1',input:nativeDecisionInput,preview:nativeAnalysis,live:nativeLive},'team-lab-native-analysis.json');
};

function syncNativeControls(){
 if(!nativeDecisionReady)return;
 const ready=nativeJournalEnabled&&!!nativeAnalysis?.top;
 nativeDecisionEl('record-preview').hidden=!ready;
 nativeDecisionEl('record-live').hidden=!ready||!nativeRecordedId||!nativeLive;
 nativeDecisionEl('feedback-panel').hidden=!nativeRevealRecorded;
 nativeDecisionEl('save-preview').disabled=!ready||nativeSaving||nativeDecisionBusy||!!nativeRecordedId||nativeRevealStarted;
 nativeDecisionEl('save-reveal').disabled=!nativeRecordedId||!nativeLive||nativeSaving||nativeDecisionBusy||nativeRevealRecorded;
 nativeDecisionEl('save-feedback').disabled=!nativeRevealRecorded||nativeFeedbackRecorded||nativeSaving||nativeDecisionBusy;
 nativeDecisionEl('analyze').disabled=nativeDecisionBusy||nativeSaving||nativeDraftBusy;
 nativeDecisionEl('engine-revision').disabled=nativeDecisionBusy||nativeSaving;
 nativeDecisionEl('workers').disabled=nativeDecisionBusy||nativeSaving||!nativeUnifiedRevision(nativeDecisionEl('engine-revision').value);
 nativeDecisionEl('apply-preview').disabled=nativeDecisionBusy||nativeSaving;
 nativeDecisionEl('next-match').disabled=nativeDecisionBusy||nativeSaving;
 nativeDecisionEl('adapt').disabled=nativeRevealRecorded||nativeDecisionBusy||nativeSaving||!nativeAnalysis?.top||(nativeTrialEnabled&&nativeUnified()&&!nativeRecordedId);
 for(const e of nativeDecisionEl('live-inputs').querySelectorAll('select'))e.disabled=nativeRevealRecorded||nativeDecisionBusy||nativeSaving;
 if(nativeM31()&&nativePreviewChallengeClosed)for(const id of ['bring-row','own-lead-1','own-lead-2','live-mega'])nativeDecisionEl(id).disabled=true;
 if(nativeTrialEnabled&&nativeUnified()&&!nativeRecordedId)for(const id of ['reveal-1','reveal-2'])nativeDecisionEl(id).disabled=true;
 nativeDecisionEl('cancel').disabled=!nativeDecisionBusy;
 nativeDecisionEl('reserve-panel').hidden=nativeUnified()||!nativeLive?.read?.best;
 nativeDecisionEl('compare-reserves').disabled=nativeSaving||nativeDecisionBusy||!nativeLive?.read?.best;
 nativeDecisionEl('export-reserves').disabled=nativeSaving||nativeDecisionBusy||!nativeReserveLive;
 nativeDecisionEl('quartet-panel').hidden=nativeUnified()||!nativeAnalysis?.top;
 nativeDecisionEl('compare-quartets').disabled=nativeSaving||nativeDecisionBusy||!nativeAnalysis?.top||nativeRevealStarted;
 nativeDecisionEl('export-quartets').disabled=nativeSaving||nativeDecisionBusy||!nativeQuartetComparison;
 nativeDecisionEl('compare-t2').disabled=nativeM31()||nativeSaving||nativeDecisionBusy||!nativeLive?.read?.best;
 nativeDecisionEl('export-t2').disabled=nativeSaving||nativeDecisionBusy||!nativeT2;
 nativeDecisionEl('challenge').disabled=nativeM31()||nativeSaving||nativeDecisionBusy||!nativeLive?.read?.best;
 nativeDecisionEl('export-challenge').disabled=nativeSaving||nativeDecisionBusy||!nativeChallenge;
 nativeDecisionEl('threat-audit-panel').hidden=!nativeUnified()||nativeM31()||!nativeLive?.read?.best?.plan;
 nativeDecisionEl('threat-audit').disabled=nativeSaving||nativeDecisionBusy||!nativeLive?.read?.best?.plan;
 nativeDecisionEl('threat-export').disabled=nativeSaving||nativeDecisionBusy||!nativeThreatAudit;
 nativeDecisionEl('threat-shadow').disabled=nativeSaving||nativeDecisionBusy||!nativeLive?.read?.best?.plan;
 nativeDecisionEl('threat-mode').disabled=nativeSaving||nativeDecisionBusy;
 nativeDecisionEl('preview-challenge-panel').hidden=!nativeUnified()||nativeM31()||!nativeAnalysis?.top;
 nativeDecisionEl('preview-challenge').disabled=nativeSaving||nativeDecisionBusy||nativeRevealStarted||nativePreviewChallengeClosed||!nativeAnalysis?.top||nativeAnalysis.ranking.length<2;
 nativeDecisionEl('preview-challenge-export').disabled=nativeSaving||nativeDecisionBusy||!nativePreviewChallenge;
 nativeDecisionEl('threat-shadow-export').disabled=nativeSaving||nativeDecisionBusy||!nativeThreatShadow;
 nativeDecisionEl('refine-panel').hidden=!nativeQuartetComparison?.top;
 nativeDecisionEl('refine-bring').disabled=nativeSaving||nativeDecisionBusy||nativeRevealStarted;
 nativeDecisionEl('refine-lead').disabled=nativeSaving||nativeDecisionBusy||nativeRevealStarted||!nativeQuartetComparison?.top;
 nativeDecisionEl('use-refined').disabled=nativeSaving||nativeDecisionBusy||nativeRevealStarted||!nativeRefined?.top;
 nativeDecisionEl('export-refined').disabled=nativeSaving||nativeDecisionBusy||!nativeRefined;
 if(typeof syncTrialReveal==='function')syncTrialReveal();
 if(typeof syncTrialBattleSubview==='function')syncTrialBattleSubview();
 if(typeof syncTrialBriefingStatus==='function')syncTrialBriefingStatus();
 if(typeof syncTrialConfiguration==='function')syncTrialConfiguration();
}
function initNativeJournalUI(){
 nativeDecisionEl('journal-history').hidden=false;
 const fields=nativeDecisionEl('feedback-fields');
 for(const [id,label,choices] of [
  ['selection','SelectionWorked',[['unknown','Sin evaluar'],['yes','Sí'],['partial','Parcialmente'],['no','No']]],
  ['lead','LeadWorked',[['unknown','Sin evaluar'],['yes','Sí'],['partial','Parcialmente'],['no','No']]],
  ['turn','TurnWorked',[['unknown','Sin evaluar'],['yes','Sí'],['partial','Parcialmente'],['no','No']]],
  ['plan','Plan usado',[['unknown','Sin registrar'],['primary','Principal'],['alternative','Alternativo'],['own','Propio']]],
  ['adherence','Adherencia al plan',[['unknown','Sin registrar'],['yes','Sí'],['partial','Parcialmente'],['no','No']]],
  ['result','Resultado',[['unknown','Sin registrar'],['win','Victoria'],['loss','Derrota']]]
 ])nativeSelect(fields,label,'native-feedback-'+id,choices.map(([value,label])=>({value,label})),'unknown');
}
async function refreshNativeJournal(){
 if(!nativeJournalEnabled)return;
 try{
  const rows=await api('native/journal');
  const select=nativeDecisionEl('history'),prev=select.value,prevLabel=select.selectedOptions[0]?.textContent;
  options(select,rows.map(r=>({value:r.id,label:r.team+' · '+r.season+' · '+(r.revision??'M16')+' · '+r.phase+' · '+r.availableAt.slice(0,16)})));
  if(prev&&prevLabel&&!rows.some(r=>r.id===prev))select.append(new Option(prevLabel,prev));
  if(Array.from(select.options).some(o=>o.value===prev))select.value=prev;
  nativeDecisionEl('history-status').textContent=rows.length+' sesiones recientes.';
  if(typeof refreshTrialLogAfterJournal==='function')refreshTrialLogAfterJournal();
 }catch(e){nativeDecisionEl('history-status').textContent=e.message;}
}
async function journalAction(fn,root){
 if(nativeSaving||!nativeJournalEnabled)return;
 nativeSaving=true;syncNativeControls();
 const serial=nativeDecisionSerial;
 try{await fn(serial);}
 catch(e){if(serial===nativeDecisionSerial)root.textContent=e.message;}
 finally{if(serial===nativeDecisionSerial){nativeSaving=false;syncNativeControls();}await refreshNativeJournal();}
}
async function renderPriorOpponentObservations(id,serial){
 const root=nativeDecisionEl('prior-evidence');
 try{
  const report=await api('native/journal/opponent-observations',{id});
  if(serial!==nativeDecisionSerial||nativeRecordedId!==id)return;
  nativePriorOpponent=report;
  root.querySelector('.native-opponent-history')?.remove();
  const section=element('details');section.className='native-opponent-history';
  section.append(element('summary','Opponent Intel · observaciones anteriores al preview'),element('p','Season actual: '+report.sessions.sameSeason+' sesiones · otras seasons: '+report.sessions.otherSeason+' · sin Learning ni probabilidades.'));
  if(report.truncated)section.append(element('p','Límite de historial aplicado: '+report.examined+'/'+report.eligibleBeforeBound));
  for(const row of report.rows){
   const card=element('div');card.className='build';
   card.append(element('strong',row.name));
   for(const [key,label] of [['sameSeason','Season actual'],['otherSeason','Otras seasons']]){
    const d=row[key];card.append(element('p',label+' · '+d.previews+' previews · '+d.lead+' leads registrados · '+d.observedBack+' reservas registradas'));
    for(const [k,name] of [['moves','Moves reportados'],['attemptedMoves','Intentados (no ejecutados necesariamente)'],['abilities','Abilities'],['items','Items'],['megaForms','Megas']]){
     if(d[k].distinct)card.append(element('p',name+' · '+d[k].labels.map(x=>x.label+' ('+x.sessions+')').join(' / ')));
    }
   }
   section.append(card);
  }
  root.append(section);
 }catch(e){
  if(serial===nativeDecisionSerial&&nativeRecordedId===id){const note=element('p','Opponent Intel no disponible: '+e.message);note.className='native-opponent-history';root.append(note);}
 }
}
// M33 report is intentionally never sent to the decision worker or persisted
// into recommendation snapshots. Failure cannot prevent the recorded reveal.
async function renderLearningShadow(id,phase,serial){
 const root=nativeDecisionEl(phase==='preview'?'prior-evidence':'live-evidence');
 const current=()=>serial===nativeDecisionSerial&&nativeRecordedId===id;
 try{
  const report=await api('native/journal/learning-shadow',{id,phase});
  if(!current())return;
  if(report.scope!=='native-learning-shadow-v1'||report.phase!==phase||report.learningActive!==false||report.rankingActive!==false)throw Error('Respuesta shadow inválida');
  root.querySelector('.native-learning-shadow')?.remove();
  const d=element('details');d.className='native-learning-shadow';d.dataset.matched=String(report.matchedSessions);
  d.append(element('summary','Learning / Confidence · shadow (no activo)'));
  d.append(element('p',report.matchedSessions+' sesiones de contexto exacto · '+report.scannedSessions+' revisadas de '+report.availableSessions+'.'));
  d.append(element('small','Corte: '+report.cutoff+' · '+(report.cutoffKind==='client-start-conservative'?'inicio local conservador, reloj no verificado':'preview guardado en servidor, inicio de Analyze no verificado')));
  if(report.truncated)d.append(element('p','Muestra truncada: ausencia de evidencia no implica ausencia de historial.'));
  if(!report.matchedSessions&&!report.truncated)d.append(element('p','Sin historial comparable: cold-start, sin ajuste por Learning.'));
  const counts=b=>'sí '+b.yes+' / parcial '+b.partial+' / no '+b.no+' / desconocido '+b.unknown;
  const states={'confirmed-binary-sample':'muestra binaria corroborada','limited-confirmed':'muestra corroborada limitada','declared-only':'solo declarada','no-usable-evidence':'sin evidencia utilizable'};
  const dimension=(parent,label,b)=>{
   parent.append(element('p',label+' · '+(states[b.state]??'sin clasificación')));
   parent.append(element('small','Corroborada: '+counts(b.confirmed)+' · Declarada: '+counts(b.unconfirmed)+' · Contradictoria: '+counts(b.contradicted)));
   const excluded=Object.values(b.excluded).reduce((s,n)=>s+n,0);
   if(excluded)parent.append(element('p',excluded+' no atribuibles a esta decisión.'));
   if(b.confirmedWorkedInterval95)parent.append(element('p','Intervalo descriptivo binario corroborado: '+b.confirmedWorkedInterval95.map(x=>(100*x).toFixed(0)+'%').join('–')+' (n='+b.confirmedBinarySample+').'));
  };
  if(phase==='preview'){
   for(const row of report.rows){
    const item=element('details');item.open=row.rank===1;
    item.append(element('summary','Candidato #'+row.rank+' · Bring '+row.bring.join('/')+' · Lead '+row.lead.join('/')+(row.mega?' · Mega '+row.mega:'')));
    dimension(item,'Selection',row.selection);dimension(item,'Lead',row.leadEvidence);d.append(item);
   }
  }else{
   for(const [label,plan] of Object.entries(report.plans))dimension(d,label==='primary'?'Tactical · principal':'Tactical · alternativa',plan.evidence);
   if(!Object.keys(report.plans).length)d.append(element('p','Sin plan completo atribuible.'));
  }
  d.append(element('p','No modifica recomendaciones. No estima probabilidad de victoria ni confianza calibrada. Corroboración de registros, no certificación independiente.'));
  root.append(d);
 }catch(e){
  if(current()){root.querySelector('.native-learning-shadow')?.remove();const note=element('p','Learning shadow no disponible: '+e.message);note.className='native-learning-shadow';root.append(note);}
 }
}
function renderPriorEvidence(report){
 const root=nativeDecisionEl('prior-evidence');root.replaceChildren(element('h3','Evidencia previa · build exacta'));
 root.append(element('p',report.sample+' feedback anteriores al preview guardado de la misma revisión/configuración; no modifica ranking.'));
 for(const [key,x] of Object.entries(report.feedback))root.append(element('p',key+' · sí '+x.yes+' / parcial '+x.partial+' / no '+x.no+' / sin evaluar '+x.unknown+' / no atribuible '+x.notAttributed));
 for(const [key,x] of Object.entries(report.turnByPlan??{}))root.append(element('p','Turn · '+key+' · sí '+x.yes+' / parcial '+x.partial+' / no '+x.no+' / no atribuible '+x.notAttributed));
 if(report.exactPreview){root.append(element('p','Mismo preview completo: '+report.exactPreview.sample+' casos previos.'));
  for(const [key,x] of Object.entries(report.exactPreview.feedback))root.append(element('p','Mismo preview y decisión · '+key+' · sí '+x.yes+' / parcial '+x.partial+' / no '+x.no+' / no atribuible '+x.notAttributed));}
 if(report.observationQuality){const d=element('details');d.append(element('summary','Corroboración de feedback por observaciones previas'));
  for(const [k,x] of Object.entries(report.observationQuality))d.append(element('p',k+' · '+x.confirmed+' confirmado / '+x.unconfirmed+' sin confirmar / '+x.contradicted+' contradictorio / '+x.notAttributed+' no atribuible'));
  d.append(element('small','Las etiquetas declaradas no se reescriben; una acción interrumpida no demuestra una decisión distinta.'));root.append(d);}
 root.append(element('p','W/L secundario · '+report.resultSecondary.win+' victorias / '+report.resultSecondary.loss+' derrotas.'));
}
nativeDecisionEl('save-preview').onclick=()=>{
 if(!nativeAnalysis?.top||nativeRecordedId||nativeRevealStarted||nativeDecisionBusy)return;
 journalAction(async serial=>{
  const r=await api('native/journal/preview',{input:nativeDecisionInput,preview:nativeAnalysis});
  if(serial!==nativeDecisionSerial)return;
  nativeRecordedId=r.session;nativePriorReceipt={previewId:r.session,previewSha256:r.sha256,cutoff:r.availableAt};nativeDecisionEl('journal-status').textContent='Preview registrado antes del reveal · '+r.availableAt;
  const evidence=await api('native/journal/evidence',{id:r.session});
  if(serial===nativeDecisionSerial){renderPriorEvidence(evidence);await renderPriorOpponentObservations(r.session,serial);await renderLearningShadow(r.session,'preview',serial);}
 },nativeDecisionEl('journal-status'));
};
nativeDecisionEl('save-reveal').onclick=()=>{
 if(!nativeRecordedId||!nativeLive||nativeRevealRecorded||nativeDecisionBusy)return;
 journalAction(async serial=>{
  const r=await api('native/journal/reveal',{id:nativeRecordedId,live:nativeLive});
  if(serial!==nativeDecisionSerial)return;
  nativeRevealRecorded=true;nativeDecisionEl('feedback-status').textContent='Reveal registrado · '+r.availableAt+' · la sesión no se reescribe.';
  if(nativeTrialEnabled&&typeof registerMount==='function'){
   registerMount($('native-register-live'),r.session);
   if(typeof trialOpenRegister==='function')trialOpenRegister();
   registerBindFeedback($('native-feedback-panel'),r.session,Object.fromEntries(['selection','lead','turn','plan','adherence','result'].map(k=>[k,nativeDecisionEl('feedback-'+k)])),nativeDecisionEl('feedback-notes'),nativeDecisionEl('save-feedback'));
  }
  const prior=await api('native/journal/live-evidence',{id:r.session});
  if(serial===nativeDecisionSerial){renderLiveEvidence(prior);await renderLearningShadow(r.session,'live',serial);}
 },nativeDecisionEl('feedback-status'));
};
nativeDecisionEl('save-feedback').onclick=()=>{
 if(!nativeRecordedId||!nativeRevealRecorded||nativeFeedbackRecorded||nativeDecisionBusy)return;
 journalAction(async serial=>{
  const value={id:nativeRecordedId};
  for(const id of ['selection','lead','turn','plan','adherence','result'])value[id]=nativeDecisionEl('feedback-'+id).value;
  const notes=nativeDecisionEl('feedback-notes').value;if(notes)value.notes=notes;
  try{
   if(nativeTrialEnabled&&typeof registerFinalPayload==='function')value.register=await registerFinalPayload(value.id,value);
   const r=await api('native/journal/feedback',value);
   if(nativeTrialEnabled&&typeof registerAfterFeedback==='function')await registerAfterFeedback(value.id);
   if(serial!==nativeDecisionSerial)return;
   nativeFeedbackRecorded=true;nativeDecisionEl('feedback-status').textContent='Feedback registrado · '+r.availableAt+' · evidencia todavía en modo lectura.';
  }finally{if(typeof registerReleaseFinal==='function')registerReleaseFinal(value.id);}
 },nativeDecisionEl('feedback-status'));
};
nativeDecisionEl('refresh-history').onclick=refreshNativeJournal;
nativeDecisionEl('export-session').onclick=async()=>{
 try{const id=nativeDecisionEl('history').value;if(!id)throw Error('Elegí una sesión.');
  downloadLocalJson(await api('native/journal/detail',{id}),'team-lab-native-session.json');}
 catch(e){nativeDecisionEl('history-status').textContent=e.message;}
};

function clearNativeReserveResult(){
 nativeReserveLive=null;nativeT2=null;nativeChallenge=null;nativeThreatAudit=null;nativeThreatShadow=null;nativeDecisionEl('threat-shadow-result').replaceChildren();nativeDecisionEl('threat-result').replaceChildren();nativeDecisionEl('challenge-result').replaceChildren();nativeDecisionEl('reserve-result').replaceChildren();nativeDecisionEl('t2-result').replaceChildren();
}
nativeDecisionEl('compare-reserves').onclick=()=>{
 if(nativeSaving||nativeDecisionBusy||!nativeDecisionWorker||!nativeLive?.read?.best)return;
 clearNativeReserveResult();nativeBusy(true);
 nativeDecisionEl('reserve-result').textContent='Evaluando reservas hipotéticas…';
 const {reveal,bring,lead,mega}=nativeLive;
 nativeDecisionWorker.postMessage({kind:'adapt-reserves',requestId:++nativeDecisionSerial,payload:{reveal,selection:{bring,lead,mega}}});
};
nativeDecisionEl('export-reserves').onclick=()=>{
 if(!nativeReserveLive)return;
 downloadLocalJson({format:'team-lab-native-reserve-comparison-v1',input:nativeDecisionInput,comparison:nativeReserveLive},'team-lab-reserve-comparison.json');
};

function renderNativeQuartets(r,ms){
 const root=nativeDecisionEl('quartet-result');root.replaceChildren(element('p',r.ranking.length+'/15 cuartetos · '+r.scope.scenarioCount+' hipótesis por cuarteto · '+r.metrics.branches+' ramas · '+(ms/1000).toFixed(2)+' s.'));
 if(!r.top){root.append(element('p','Sin finalistas evaluables.'));return;}
 options(nativeDecisionEl('refine-bring'),r.ranking.map((x,i)=>({value:String(i),label:'#'+x.rank+' '+namesFor(x.bring)})));
 nativeDecisionEl('refine-bring').value='0';
 root.append(element('strong','Bring 4 con reservas · '+namesFor(r.top.bring)),element('p','Lead fijo · '+namesFor(r.top.lead)+' · ranking M16 #'+r.top.baselineRank));
 const wrap=element('div'),table=element('table'),head=element('thead'),tr=element('tr'),body=element('tbody');
 wrap.className='table-scroll';
 for(const x of ['# M20','# M16','Cuarteto','Lead','Peor','Cola inferior','Cobertura'])tr.append(element('th',x));
 head.append(tr);table.append(head,body);wrap.append(table);root.append(wrap);
 for(const x of r.ranking){const row=element('tr');for(const v of [x.rank,x.baselineRank,namesFor(x.bring),namesFor(x.lead),number(x.worst),number(x.lowerQuartile),(100*x.coverage).toFixed(1)+'%'])row.append(element('td',v));body.append(row);}
 for(const w of r.warnings)root.append(element('p',w));
}
nativeDecisionEl('compare-quartets').onclick=()=>{
 if(nativeSaving||nativeDecisionBusy||nativeRevealStarted||!nativeAnalysis?.top)return;
 nativeQuartetComparison=null;clearNativeRefinement();nativeBusy(true);nativeDecisionEl('quartet-result').textContent='Evaluando cuartetos…';
 nativeDecisionWorker.postMessage({kind:'compare-quartets',requestId:++nativeDecisionSerial});
};
nativeDecisionEl('export-quartets').onclick=()=>{
 if(nativeQuartetComparison)downloadLocalJson({format:'team-lab-native-quartet-comparison-v1',input:nativeDecisionInput,comparison:nativeQuartetComparison},'team-lab-quartet-comparison.json');
};
function renderNativeT2(r,ms){
 const root=nativeDecisionEl('t2-result');root.replaceChildren(element('p','T2 condicional · '+r.metrics.continuationBranches+' ramas adicionales · '+(ms/1000).toFixed(2)+' s.'));
 for(const w of r.warnings)root.append(element('p',w));
 const risk=r.read.accuracy;
 if(risk){
  root.append(element('h3','Sensibilidad a precisión base'),element('p',risk.preferredKey?
   'Preferencia condicional entre dos planes: '+(risk.preferredKey===risk.allHitKey?'principal':'alternativo'):'Cobertura incompleta: sin preferencia.'));
  for(const x of risk.candidates)root.append(element('p',x.actions.map(a=>a.moveName).join(' + ')+' · peor media ponderada '+number(x.worstExpected)+' · mínimo '+number(x.minOutcome?.score)+' · '+x.realizations+' ramas · cobertura '+(100*x.coverage).toFixed(1)+'%'));
  for(const w of risk.warnings)root.append(element('p',w));
 }
 for(const [label,p] of [['Principal',r.read.best],['Alternativa',r.read.alternative]]){
  if(!p)continue;
  root.append(element('h3',label+' · peor rama T1'),element('p','Hipótesis '+p.worstCase.scenario+' · T1 '+number(p.worst)));
  const c=p.continuation;
  if(!c?.best){root.append(element('p',c?.status==='terminal'?'Rama terminal; no hay T2.':'Sin continuación soportada.'));continue;}
  root.append(element('p','Reemplazos propios: '+(c.best.ownReplacement.map(x=>x.actor+' → '+x.replacement).join(' / ')||'ninguno')+' · opciones propias '+c.ownReplacementOptions+' / rivales '+c.rivalReplacementOptions));
  const x=c.best.responses[0];
  root.append(element('p','Respuesta rival más desfavorable: '+(x.rivalReplacement.map(a=>a.actor+' → '+a.replacement).join(' / ')||'sin reemplazos')));
  renderPlan(root,'T2 hipotético principal',x.best);renderPlan(root,'T2 hipotético alternativo',x.alternative);
 }
}
nativeDecisionEl('compare-t2').onclick=()=>{
 if(nativeSaving||nativeDecisionBusy||!nativeLive?.read?.best)return;
 nativeT2=null;nativeBusy(true);nativeDecisionEl('t2-result').textContent='Explorando continuación hipotética…';
 const {reveal,bring,lead,mega}=nativeLive;
 nativeDecisionWorker.postMessage({kind:'adapt-two-turn',requestId:++nativeDecisionSerial,payload:{reveal,selection:{bring,lead,mega}}});
};
nativeDecisionEl('export-t2').onclick=()=>{
 if(nativeT2)downloadLocalJson({format:'team-lab-native-two-turn-comparison-v1',input:nativeDecisionInput,comparison:nativeT2},'team-lab-two-turn-comparison.json');
};

function renderThreatCoverage(report){
 if(!report)return;
 const root=nativeDecisionEl('analysis-warnings'),details=element('details');details.id='native-threat-coverage';
 details.append(element('summary','Cobertura de amenazas por hipótesis · M31'));
 if(report.error){details.append(element('p','Diagnóstico no disponible: '+report.error));root.append(details);return;}
 details.append(element('p',report.missing+' pares slot/capacidad omitidos por los perfiles originales. Fuente: '+(report.evidence==='caller-provided-builds'?'builds aportadas':'posibilidades del catálogo, no frecuencia')+'.'));
 for(const row of report.rows)details.append(element('p',row.name+' · '+row.represented.length+'/'+row.possible.length+' mecanismos · omitidos: '+(row.missing.join(' / ')||'ninguno')+' · '+row.unsupportedMoves+' moves fuera de simulación'));
 root.append(details);
}
function renderPreviewChallenge(r,ms){
 const root=nativeDecisionEl('preview-challenge-result');root.replaceChildren(element('p','Comparación pre-reveal · '+(ms/1000).toFixed(2)+' s · '+r.searchBranches+' ramas de búsqueda.'));
 for(const x of r.rows){root.append(element('p','#'+x.rank+' · '+namesFor(x.bring)+' · Lead '+namesFor(x.lead)+' · '+(x.complete?'peor '+number(x.worst)+' / media de peores '+number(x.meanPairWorst):'cobertura incompleta')));const missing=x.reads.filter(y=>!y.complete);if(missing.length){const d=element('details');d.append(element('summary',missing.length+'/15 pares no evaluables'));for(const y of missing)d.append(element('p',y.pair.map(i=>nativeDecisionInput.rivals[i-1]).join(' / ')+' · '+y.searchStatus+' · '+y.searchScope.covered+'/'+y.searchScope.hypotheses+' tableros · '+y.searchScope.commonActions.map(a=>a.actor+': '+a.common+' acciones comunes').join(' / ')));root.append(d);}}
 root.append(element('strong',r.selectedRank===null?'Comparación incompleta; no hay candidato':'Candidato de búsqueda #'+r.selectedRank+' · '+(r.verdict==='same-finalist'?'mismo finalista':r.verdict)));
 if(r.proposal)root.append(element('p','Propuesta fijada con datos de búsqueda: #'+(r.proposal.selectedRank??'—')+' · '+r.proposal.reason));
 if(r.held)root.append(element('p','Pares reservados completos '+r.held.coveredPairs+'/15 · Δ peor '+(r.held.deltaWorst===null?'—':number(r.held.deltaWorst))+' · Δ media '+(r.held.deltaMeanPairWorst===null?'—':number(r.held.deltaMeanPairWorst))));
 root.append(element('small','La selección experimental no usa el lead real ni las familias reservadas. M23 permanece activo.'));
}
nativeDecisionEl('preview-challenge').onclick=()=>{
 if(!nativeUnified()||!nativeDecisionWorker||nativeRevealStarted||nativePreviewChallengeClosed||nativeDecisionBusy||nativeSaving||!nativeAnalysis?.top)return;
 nativePreviewChallenge=null;nativeBusy(true);nativeDecisionEl('preview-challenge-result').textContent='Comparando finalistas…';
 nativeDecisionWorker.postMessage({kind:'preview-challenge',requestId:++nativeDecisionSerial,payload:{prior:nativePriorOpponent,priorReceipt:nativePriorReceipt}});
};
nativeDecisionEl('preview-challenge-export').onclick=()=>{
 if(nativePreviewChallenge)downloadLocalJson({format:'team-lab-preview-challenge-v1',input:nativeDecisionInput,preview:nativeAnalysis,diagnostic:nativePreviewChallenge},'team-lab-preview-challenge.json');
};
function renderThreatAudit(r,ms){
 const root=nativeDecisionEl('threat-result');root.replaceChildren(element('p','Auditoría M31 · '+(ms/1000).toFixed(2)+' s · mismos planes, sin modificar ranking.'));
 for(const row of r.rows){root.append(element('p',row.name+' · faltaban '+row.missing.length+' mecanismos de control · '+row.remaining.length+' aún sin cubrir'));
  if(row.observed?.eligible.length)root.append(element('p',row.observed.eligible.length+' observaciones repetidas elegibles · '+row.observed.remaining.length+' sin incluir por presupuesto.'));
  if(row.axes){const labels={control:'Control',offense:'Tipo / categoría ofensiva',ability:'Habilidad',item:'Item (lista acotada)'};const d=element('details');d.append(element('summary','Cobertura por dimensión · '+row.name));for(const [key,a] of Object.entries(row.axes))d.append(element('p',labels[key]+' · '+a.missing.length+' omitidos, '+(a.missing.length-a.remaining.length)+' recuperados · restantes: '+(a.remaining.join(' / ')||'ninguno')));root.append(d);}
 }
 for(const [label,g] of [['Hipótesis originales',r.baseline],['Hipótesis adicionales',r.additional]]){
  root.append(element('h4',label+' · '+g.covered+'/'+g.hypotheses+' tableros'));
  if(g.responseCoverage){const c=g.responseCoverage;root.append(element('small','Respuestas '+c.sampled+'/'+c.available+' · acciones cubiertas '+c.actionsCovered+'/'+c.actionsAvailable+' (sumadas por tablero).'));}
  for(const p of g.plans){const label=p.index===0?'Principal':'Alternativa';root.append(element('p',label+' · peor '+(p.worst===null?'—':number(p.worst))+' · media '+(p.mean===null?'—':number(p.mean))+' · '+p.branches+' ramas · '+p.unsupported+' tableros sin plan legal'));
   const modes=Object.entries(p.modes??{});if(modes.length){const d=element('details');d.append(element('summary',label+' · control de campo y setup'));for(const [k,v] of modes)d.append(element('p',k+' · seleccionado '+v.selected+' / actuó '+v.acted+' / cancelado '+v.cancelled+' / modo activo al cierre '+v.endActive));root.append(d);}
  }
 }
 root.append(element('small','Scores condicionales en el mismo modelo, no probabilidades. Si difiere la cobertura de planes, no comparar como si fuera equivalente.'));
}
nativeDecisionEl('threat-mode').onchange=()=>{nativeThreatAudit=null;nativeThreatShadow=null;nativeDecisionEl('threat-result').replaceChildren();nativeDecisionEl('threat-shadow-result').replaceChildren();syncNativeControls();};
nativeDecisionEl('threat-audit').onclick=()=>{
 if(!nativeUnified()||nativeSaving||nativeDecisionBusy||!nativeDecisionWorker||!nativeLive?.read?.best?.plan)return;
 const {reveal,bring,lead,mega,read}=nativeLive,plans=[read.best?.plan,read.alternative?.plan].filter(Boolean);
 nativeThreatAudit=null;nativeBusy(true);nativeDecisionEl('threat-result').textContent='Evaluando las mismas acciones contra más hipótesis…';
 nativeDecisionWorker.postMessage({kind:'threat-audit',requestId:++nativeDecisionSerial,payload:{reveal,selection:{bring,lead,mega},plans,variantMode:nativeDecisionEl('threat-mode').value,prior:nativePriorOpponent,priorReceipt:nativePriorReceipt}});
};
nativeDecisionEl('threat-export').onclick=()=>{
 if(nativeThreatAudit&&nativeLive)downloadLocalJson({format:'team-lab-threat-audit-v1',input:nativeDecisionInput,live:nativeLive,diagnostic:nativeThreatAudit},'team-lab-threat-audit.json');
};
function renderThreatShadow(r,ms){
 const root=nativeDecisionEl('threat-shadow-result');root.replaceChildren(element('p','Candidato experimental · '+(r.variantMode==='mixed'?'variantes mixtas':'control')+' · '+(ms/1000).toFixed(2)+' s · no cambia el plan M23.'));
 if(!r.candidate){root.append(element('p',r.status==='insufficient-variant-families'?'Variantes insuficientes para separar búsqueda y validación.':'Búsqueda incompleta; no se propone un candidato.'));return;}
 const labels={'same-plan':'Conserva el plan original','observed-model-regression':'Se detectó regresión en al menos un grupo','conditional-nonregression-held-worst-improved':'Mejora condicional en peor rama reservada, sin regresión en los grupos evaluados','no-demonstrated-held-worst-improvement':'No demuestra mejora en peor rama reservada','incomplete-comparison':'Comparación incompleta'};
 root.append(element('strong',labels[r.verdict]??r.verdict));
 if(r.proposal)root.append(element('p','Propuesta conservadora, fijada antes de la evaluación reservada: '+(r.proposal.selected==='original'?'conservar M23':'candidato')+' · '+r.proposal.reason));
 if(r.prior)root.append(element('small',r.prior.used?'Prioridad a reportes repetidos de la season del preview. No se asume build conjunta.':'Sin observaciones repetidas aplicadas a estas variantes.'));
 const roster=nativeDecisionInput.draft.members,actor=id=>id?.[0]==='o'?roster[Number(id.slice(1))-1]?.name:nativeDecisionInput.rivals[Number(id?.slice(1))-1];
 for(const a of r.candidate){const info=nativeKnowledge.getOptions(actor(a.actor)),move=info?.moves.find(m=>m.id===a.move)?.name??a.move??a.kind;
  root.append(element('p',actor(a.actor)+' · '+move+(a.target?' → '+actor(a.target):'')+(a.replacement?' · entra '+actor(a.replacement):'')));
 }
 root.append(element('p',r.partition.fitFamilies.length+' familias para búsqueda · '+r.partition.heldFamilies.length+' reservadas para evaluación'));
 for(const [k,label] of [['baseline','Originales'],['fit','Ampliadas de búsqueda'],['held','Reservadas']]){
  const d=r.deltas?.[k],g=r.groups?.[k];if(g)root.append(element('p',label+' · '+g.covered+'/'+g.hypotheses+' tableros · Δ peor '+(d?number(d.worst):'—')+' · Δ media '+(d?number(d.mean):'—')));
 }
 if(r.continuation?.cases.length){const d=element('details');d.append(element('summary','T2 condicional · mismas peores ramas reservadas'));
  for(const [i,c] of r.continuation.cases.entries()){d.append(element('strong','Testigo '+(i+1)));for(const p of c.plans)d.append(element('p',(p.index===0?'Original':'Candidato')+' · T1 '+(p.t1Score===null?'—':number(p.t1Score))+' · peor T2 '+(p.t2Worst===null?'sin cobertura completa':number(p.t2Worst))+' · '+p.branches+' ramas'));}
  d.append(element('small','Continuaciones condicionadas al tablero hipotético resuelto; no se usaron para elegir el candidato.'));root.append(d);}
 root.append(element('small','Evaluación interna, no partida real ni probabilidad. No se incorpora al journal como recomendación.'));
}
nativeDecisionEl('threat-shadow').onclick=()=>{
 if(!nativeUnified()||nativeSaving||nativeDecisionBusy||!nativeDecisionWorker||!nativeLive?.read?.best?.plan)return;
 const {reveal,bring,lead,mega,read}=nativeLive;
 nativeThreatShadow=null;nativeBusy(true);nativeDecisionEl('threat-shadow-result').textContent='Buscando candidato y evaluando familias reservadas…';
 nativeDecisionWorker.postMessage({kind:'threat-shadow',requestId:++nativeDecisionSerial,payload:{reveal,selection:{bring,lead,mega},original:read.best.plan,variantMode:nativeDecisionEl('threat-mode').value,prior:nativePriorOpponent,priorReceipt:nativePriorReceipt}});
};
nativeDecisionEl('threat-shadow-export').onclick=()=>{
 if(nativeThreatShadow&&nativeLive)downloadLocalJson({format:'team-lab-threat-shadow-v1',input:nativeDecisionInput,live:nativeLive,diagnostic:nativeThreatShadow},'team-lab-threat-shadow.json');
};
function renderOpeningChallenge(r,ms){
 const root=nativeDecisionEl('challenge-result');root.replaceChildren(element('p','Auditoría M22 · '+r.scope.covered+'/'+r.scope.hypotheses+' hipótesis · '+r.metrics.branches+' ramas · '+(ms/1000).toFixed(2)+' s.'));
 if(!r.candidate){root.append(element('p','Sin plan evaluable.'));return;}
 root.append(element('p','Candidatos '+r.scope.ownCandidates+' · respuestas rivales '+r.scope.responsePlans+'/'+r.scope.responseUniverse+' · diferencia en peor rama '+number(r.delta)));
 root.append(element('p',r.status==='partial-coverage'?'Cobertura parcial: no interpretar como mejora general.':r.baseline.key===r.candidate.key?'M19 conserva el mismo plan.':'La búsqueda ampliada seleccionó otro plan bajo este modelo.'));
 if(r.holdout?.sampled)root.append(element('p','Respuestas omitidas evaluadas después de seleccionar: '+r.holdout.sampled+'/'+r.holdout.available+' · diferencia peor rama '+number(r.holdout.delta)+' · no altera el plan.'));
 renderPlan(root,'M19 · reevaluado',r.baseline);renderPlan(root,'M22 · candidato',r.candidate);
 for(const w of r.warnings)root.append(element('p',w));
}
nativeDecisionEl('challenge').onclick=()=>{
 if(nativeSaving||nativeDecisionBusy||!nativeLive?.read?.best)return;
 nativeChallenge=null;nativeBusy(true);nativeDecisionEl('challenge-result').textContent='Auditando apertura contra más respuestas…';
 const {reveal,bring,lead,mega}=nativeLive;
 nativeDecisionWorker.postMessage({kind:'challenge-opening',requestId:++nativeDecisionSerial,payload:{reveal,selection:{bring,lead,mega}}});
};
nativeDecisionEl('export-challenge').onclick=()=>{
 if(nativeChallenge)downloadLocalJson({format:'team-lab-native-opening-challenge-v1',input:nativeDecisionInput,comparison:nativeChallenge},'team-lab-opening-challenge.json');
};

function clearNativeRefinement(){
 nativeRefined=null;nativeDecisionEl('refine-result').replaceChildren();
}
nativeDecisionEl('refine-bring').onchange=()=>{clearNativeRefinement();syncNativeControls();};
function renderNativeRefinement(r,ms){
 const root=nativeDecisionEl('refine-result');root.replaceChildren(element('p','Refinamiento · '+r.scope.modesRanked+'/'+r.scope.modesAttempted+' modos · '+r.metrics.branches+' ramas · '+(ms/1000).toFixed(2)+' s.'));
 if(!r.top)return;
 root.append(element('strong','Lead refinado · '+namesFor(r.top.lead)),element('p','Mega inicial · '+(r.top.mega?slotName(r.top.mega):'sin Mega inicial')),
  element('p','Cola inferior · inicial '+number(r.baseline?.lowerQuartile)+' / refinada '+number(r.top.lowerQuartile)));
 for(const row of r.ranking)root.append(element('p','#'+row.rank+' '+namesFor(row.lead)+' · Mega '+(row.mega?slotName(row.mega):'—')+' · cola inferior '+number(row.lowerQuartile)+' · cobertura '+(100*row.coverage).toFixed(1)+'%'));
 for(const w of r.warnings)root.append(element('p',w));
}
nativeDecisionEl('refine-lead').onclick=()=>{
 if(nativeSaving||nativeDecisionBusy||nativeRevealStarted||!nativeQuartetComparison?.top)return;
 const row=nativeQuartetComparison.ranking[Number(nativeDecisionEl('refine-bring').value)];if(!row)return;
 clearNativeRefinement();nativeBusy(true);
 nativeDecisionEl('refine-result').textContent='Evaluando todos los leads del cuarteto…';
 nativeDecisionWorker.postMessage({kind:'refine-quartet',requestId:++nativeDecisionSerial,payload:{bring:row.bring}});
};
nativeDecisionEl('use-refined').onclick=()=>{
 if(nativeSaving||nativeDecisionBusy||nativeRevealStarted||!nativeRefined?.top)return;
 const r=nativeRefined.top,sorted=x=>[...x].sort((a,b)=>a-b).join(':');
 const i=nativeAnalysis.ranking.findIndex(x=>sorted(x.bring)===sorted(r.bring));if(i<0)return;
 nativeDecisionEl('bring-row').value=String(i);updateNativeLiveSelection();
 nativeDecisionEl('own-lead-1').value=String(r.lead[0]);nativeDecisionEl('own-lead-2').value=String(r.lead[1]);updateNativeMega(r.mega);
 nativeDecisionEl('refine-result').append(element('p','Selección cargada en Live. El preview M16 original y su atribución no se modificaron.'));
};
nativeDecisionEl('export-refined').onclick=()=>{
 if(nativeRefined)downloadLocalJson({format:'team-lab-native-lead-refinement-v1',input:nativeDecisionInput,comparison:nativeRefined},'team-lab-lead-refinement.json');
};

function renderIntegratedLive(root,c){
 const detail=element('details');detail.open=true;
 detail.append(element('summary','M31 · gate táctico y continuidad'),element('p','Origen del principal: '+c.livePlanSource+' · '+c.reason),element('p',c.selectionOverride?'Selección propia modificada por el usuario antes del reveal.':'Selección del preview conservada.'));
 if(c.validation?.deltas){for(const [k,v] of Object.entries(c.validation.deltas))if(v)detail.append(element('p',k+' · Δ peor '+number(v.worst)+' / Δ media '+number(v.mean)));}
 if(c.continuation?.cases.length){detail.append(element('h4','T2 condicionado a testigos reservados'));for(const row of c.continuation.cases){detail.append(element('p','Hipótesis '+row.scenario));for(const p of row.plans)detail.append(element('p',(p.index===0?'Control M23':'Candidato mixto')+' · T1 '+number(p.t1Score)+' / peor T2 '+number(p.t2Worst)+' · cobertura '+number(p.coverage)));}}
 detail.append(element('small','No es probabilidad de victoria ni selección con información futura. Learning desactivado.'));
 root.append(detail);
}
function renderUnifiedDiagnostics(root,d,read){
 const detail=element('details');detail.append(element('summary','Riesgo de precisión y continuación T2 de estos mismos planes'));
 if(d.accuracy){
  const a=d.accuracy;detail.append(element('p',a.preferredKey?'Preferencia condicional por precisión base: '+(a.preferredKey===read.best.key?'principal':'alternativo'):'Cobertura insuficiente para preferir un plan.'));
  for(const x of a.candidates)detail.append(element('p',x.actions.map(y=>y.moveName).join(' + ')+' · peor media '+number(x.worstExpected)+' · mínimo '+number(x.minOutcome?.score)+' · '+x.realizations+' ramas.'));
  if(a.preferredKey&&a.preferredKey!==read.best.key)detail.append(element('p','Advertencia: la precisión base favorece la alternativa. No se cambió el ranking all-hit.'));
  for(const w of a.warnings)detail.append(element('p',w));
 }
 for(const c of d.continuation){
  detail.append(element('h3',(c.key===read.best.key?'Principal':'Alternativa')+' · T2 desde su peor rama T1'));
  if(!c.result?.best){detail.append(element('p',c.result?.status==='terminal'?'Rama terminal':'Sin continuación soportada'));continue;}
  const x=c.result.best.responses[0];
  detail.append(element('p','Reemplazo propio hipotético · '+(c.result.best.ownReplacement.map(y=>y.actor+' → '+y.replacement).join(' / ')||'ninguno')));
  renderPlan(detail,'T2 condicional',x.best);
 }
 detail.append(element('p','No predice el tablero real ni reordena T1 usando información futura.'));
 root.append(detail);
}

function renderLiveEvidence(r){
 const root=nativeDecisionEl('live-evidence');root.replaceChildren(element('h3','Evidencia previa de estos planes'),element('p',r.matchedSessions+' sesiones con contexto exacto anteriores al preview. No modifica ranking.'));
 for(const [label,c] of Object.entries(r.plans)){
  root.append(element('p',label+' · sí '+c.yes+' / parcial '+c.partial+' / no '+c.no+' / sin evaluar '+c.unknown+' / no atribuible '+c.notAttributed));
  if(c.observationQuality){const x=c.observationQuality;root.append(element('small','Observaciones · '+x.confirmed+' confirmadas / '+x.unconfirmed+' sin confirmar / '+x.contradicted+' contradictorias'));}
  root.append(element('p',c.workedInterval95?'Intervalo descriptivo de etiquetas binarias: '+c.workedInterval95.map(x=>(100*x).toFixed(0)+'%').join('–')+' ('+c.binarySample+' etiquetas).':'Evidencia binaria insuficiente para intervalo (mínimo 5).'));
 }
 root.append(element('p','No es probabilidad de victoria ni confianza calibrada.'));
}

let nativeReviewSerial=0;
nativeDecisionEl('history').addEventListener('change',()=>{
 nativeReviewSerial++;nativeDecisionEl('review-result').replaceChildren();nativeDecisionEl('review-result').hidden=true;
});
nativeDecisionEl('review-session').onclick=async()=>{
 const id=nativeDecisionEl('history').value;if(!id)return;
 const serial=++nativeReviewSerial,root=nativeDecisionEl('review-result');
 if(typeof registerUnbindFeedback==='function')registerUnbindFeedback(root);
 root.hidden=false;root.textContent='Recuperando sesión registrada…';
 try{
  const r=await api('native/journal/detail',{id});
  if(serial!==nativeReviewSerial)return;
  const p=r.events.preview.body,live=r.events.reveal?.body,feedback=r.events.feedback?.body;
  const names=xs=>xs.map(x=>p.input.draft.members[x-1].name).join(' / ');
  root.replaceChildren(element('h3',p.input.draft.name+' · '+p.preview.revision),element('p','Preview registrado · '+r.events.preview.availableAt),element('p','Bring recomendado · '+names(p.preview.top.bring)),element('p','Lead recomendado · '+names(p.preview.top.lead)));
  if(!live){root.append(element('p','Preview sin reveal registrado. No hay evidencia de ejecución. Se puede recuperar con el snapshot exacto y verificar equivalencia antes de habilitar Live.'));if(nativeTrialEnabled){const resume=element('button','Reanudar preview guardado');resume.id='native-resume-preview';resume.className='trial-primary';resume.onclick=()=>resumeNativePreview(r);root.append(resume);}return;}
  root.append(element('p','Bring real · '+names(live.bring)),element('p','Lead real · '+names(live.lead)),element('p','Reveal · '+live.reveal.map(s=>p.input.rivals[s-1]).join(' / ')));
  renderPlan(root,'Principal registrado',live.read.best);renderPlan(root,'Alternativa registrada',live.read.alternative);
  if(nativeTrialEnabled&&typeof registerMount==='function'){const panel=element('div');panel.id='native-register-review';root.append(panel);registerMount(panel,id);}
  if(feedback){root.append(element('h3','Feedback registrado'),element('p','Registro inmutable. No modifica la recomendación.'));
   const fields=element('div');fields.className='fields';
   for(const key of ['selection','lead','turn','plan','adherence','result']){const source=nativeDecisionEl('feedback-'+key),label=source.parentElement.firstChild.textContent,value=Array.from(source.options).find(o=>o.value===feedback[key])?.textContent??feedback[key]??'—';const card=element('div');card.className='build';card.append(element('small',label),element('strong',value));fields.append(card);}
   root.append(fields);if(feedback.notes)root.append(element('p',feedback.notes));return;}
  root.append(element('h3','Feedback pendiente'),element('p','Evaluá solo esta sesión guardada. No cambia el análisis abierto ni utiliza builds actuales.'));
  const fields=element('div');fields.className='fields';root.append(fields);
  const selects={};
  for(const key of ['selection','lead','turn','plan','adherence','result']){
   const source=nativeDecisionEl('feedback-'+key);
   const choices=Array.from(source.options).filter(o=>o.value&&!(key==='plan'&&(o.value==='primary'&&!live.read.best||o.value==='alternative'&&!live.read.alternative))).map(o=>({value:o.value,label:o.textContent}));
   selects[key]=nativeSelect(fields,source.parentElement.firstChild.textContent,'native-review-field-'+key,choices,'unknown');
  }
  const noteLabel=element('label','Observaciones de la partida (opcional)'),notes=element('textarea');notes.id='native-review-notes';notes.maxLength=2000;notes.rows=4;noteLabel.append(notes);root.append(noteLabel);
  const button=element('button','Guardar feedback pendiente');button.id='native-review-save';
  const status=element('p');status.id='native-review-status';status.setAttribute('role','status');root.append(button,status);
  if(nativeTrialEnabled&&typeof registerBindFeedback==='function')registerBindFeedback(root,id,selects,notes,button);
  button.onclick=async()=>{
   if(button.disabled||serial!==nativeReviewSerial)return;button.disabled=true;
   try{
    const value={id,...Object.fromEntries(Object.entries(selects).map(([k,s])=>[k,s.value]))};
    if(notes.value)value.notes=notes.value;
    try{
     if(nativeTrialEnabled&&typeof registerFinalPayload==='function')value.register=await registerFinalPayload(id,value);
     await api('native/journal/feedback',value);
     if(nativeTrialEnabled&&typeof registerAfterFeedback==='function')await registerAfterFeedback(id);
     if(serial===nativeReviewSerial){status.textContent='Feedback pendiente guardado.';for(const s of Object.values(selects))s.disabled=true;notes.disabled=true;}
     await refreshNativeJournal();
    }finally{if(typeof registerReleaseFinal==='function')registerReleaseFinal(id);}
   }catch(e){if(serial===nativeReviewSerial){status.textContent=e.message;button.disabled=false;}}
  };
 }catch(e){if(serial===nativeReviewSerial)root.textContent=e.message;}
};
