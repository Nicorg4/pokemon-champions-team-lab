'use strict';
// Trial-only presentation. Existing inputs/handlers are moved, never cloned.
// No tactical policy, journal schema, or legacy data changes.
let trialShell=null;
function shellNode(tag,id,text,cls){
 const n=element(tag,text);if(id)n.id=id;if(cls)n.className=cls;return n;
}
function shellButton(id,text,fn,cls='secondary'){
 const b=shellNode('button',id,text,cls);b.type='button';b.onclick=fn;return b;
}
function showTrialView(view){
 if(!trialShell||!trialShell.views[view])return;
 if(trialShell.dialog.open||nativeDraftBusy)return;
 trialShell.view=view;
 for(const [key,panel] of Object.entries(trialShell.views)){
  panel.hidden=key!==view;trialShell.nav[key].setAttribute('aria-current',key===view?'page':'false');
 }
 if(view==='battle')syncTrialSteps();
 if(typeof registerRenderAll==='function')for(const s of new Set(registerMounts.values()))registerRenderAll(s);
 if(view==='stats'){syncTrialStatsView();loadTrialStats();}
 if(view==='damage')syncTrialTool();
 if(view==='log')showTrialLogSource(trialShell.logSource);
 window.scrollTo(0,0);
}
function syncTrialSteps(){
 if(!trialShell)return;
 const s=trialShell;
 for(let i=0;i<3;i++){
  s.steps[i].hidden=i!==s.step;s.stepButtons[i].setAttribute('aria-current',i===s.step?'step':'false');
  s.stepButtons[i].disabled=nativeDraftBusy||(i===2&&!nativeAnalysis);
 }
 syncTrialBattleSubview();syncTrialBriefingStatus();
}
function showTrialStep(step){
 if(!trialShell||nativeDraftBusy||!Number.isInteger(step)||step<0||step>2)return;
 if(step===2&&!nativeAnalysis)return;
 trialShell.step=step;showTrialView('battle');syncTrialSteps();
}
function syncTrialBattleSubview(){
 const s=trialShell;if(!s||!$('trial-briefing-view'))return;
 if(!nativeRevealRecorded)s.battleMode='briefing';
 const register=s.battleMode==='register'&&nativeRevealRecorded;
 $('trial-briefing-view').hidden=register;$('trial-register-view').hidden=!register;
 $('trial-subview-register').disabled=!nativeRevealRecorded;
 $('trial-subview-briefing').setAttribute('aria-current',register?'false':'page');
 $('trial-subview-register').setAttribute('aria-current',register?'page':'false');
}
// A read-only workflow cue. The original controls remain the only action
// handlers; a jump never records a preview/reveal or starts a worker.
function syncTrialBriefingStatus(){
 const root=$('trial-briefing-progress');if(!root||!trialShell)return;
 const status=$('trial-briefing-progress-label'),jump=$('trial-briefing-jump'),save=$('native-save-preview');
 const slots=['native-reveal-1','native-reveal-2'].map(id=>Number($(id).value)).filter(Boolean);
 let label,target,phase;
 if(nativeFeedbackRecorded){phase='feedback';label='Feedback registrado';target='trial-new-match';}
 else if(nativeRevealRecorded){phase='register';label='Reveal registrado · completá las acciones observadas';target='trial-subview-register';}
 else if(nativeLive){phase='live';label='T1 adaptado · falta registrar reveal';target='native-save-reveal';}
 else if(nativeRecordedId){phase='reveal';label='Preview guardado · '+slots.length+'/2 rivales revelados';target=slots.length===2?'native-adapt':'trial-reveal-panel';}
 else {phase='preview';label='Preview calculado · guardalo antes del reveal';target='native-save-preview';}
 if(!nativeAnalysis?.top){root.hidden=true;return;}
 root.hidden=false;root.dataset.phase=phase;
 const wasFocused=document.activeElement===save;
 save.hidden=phase!=='preview';jump.hidden=phase==='preview';
 const pending=nativeDecisionBusy||nativeSaving;
 status.textContent=pending?'Operación en curso · '+label:label;
 jump.dataset.target=target;jump.textContent=phase==='register'?'Ir a Register':phase==='feedback'?'Ir a nueva partida':phase==='reveal'&&slots.length<2?'Ir al reveal':phase==='reveal'?'Ir a adaptar T1':phase==='live'?'Ir a registrar reveal':'Ir a guardar preview';
 jump.disabled=pending||!!$(target)?.disabled;
 if(wasFocused&&save.hidden&&!jump.disabled)jump.focus({preventScroll:true});
}
function trialJumpToControl(){
 const target=$($('trial-briefing-jump').dataset.target);
 if(!target||target.disabled)return;
 if(target.id==='trial-subview-register'){trialSetBattleSubview('register');return;}
 target.scrollIntoView({block:'center',behavior:'instant'});
 if(target.id==='trial-reveal-panel')target.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
 else target.focus({preventScroll:true});
}
function trialSetBattleSubview(mode){
 if(!trialShell||mode==='register'&&!nativeRevealRecorded)return;
 trialShell.battleMode=mode;syncTrialBattleSubview();
 if(mode==='register')trialRenderRegisterContext();
 window.scrollTo(0,0);
}
function trialRenderRegisterContext(){
 const root=$('trial-register-context');if(!root||!nativeLive)return;
 root.replaceChildren(element('h3','Live T1 · plan guardado'));
 const plans=shellNode('div',null,null,'trial-register-plans');
 for(const [label,plan] of [['Principal',nativeLive.read.best],['Alternativa',nativeLive.read.alternative]]){
  const box=shellNode('article',null,null,'trial-register-plan');box.append(element('strong',label));
  for(const a of plan?.actions??[]){const line=shellNode('span',null,null,'trial-register-plan-action');line.append(trialSprite(a.name,'trial-reveal-art'),element('span',a.moveName+(a.targetName?' → '+a.targetName:'')+(a.replacementName?' → '+a.replacementName:'')));line.title=a.name;box.append(line);}
  if(!plan)box.append(element('span','Sin plan evaluable'));
  plans.append(box);
 }
 root.append(plans);
}
function trialOpenRegister(){
 if(!trialShell)return;
 trialShell.battleMode='register';syncTrialBattleSubview();trialRenderRegisterContext();
 if(trialShell.view==='battle'&&trialShell.step===2)window.scrollTo(0,0);
}
function trialAnalysisComplete(p){
 if(trialShell&&p){renderTrialRecommendation(p);if(trialShell.view==='battle')showTrialStep(2);else{trialShell.step=2;syncTrialSteps();}}
}
function trialAnalysisInvalidated(){
 if(!trialShell)return;
 if(trialShell.step===2)trialShell.step=1;
 trialShell.battleMode='briefing';
 $('trial-bring-cards')?.replaceChildren();
 $('trial-alternatives')?.replaceChildren();
 if($('trial-live-selection'))$('trial-live-selection').textContent='';
 $('trial-reveal-cards')?.replaceChildren();
 if($('trial-reveal-panel'))$('trial-reveal-panel').hidden=true;
 syncTrialSteps();
}
function trialSprite(name,cls='trial-art'){
 const info=nativeKnowledge.getOptions(name);
 const node=shellNode('span',null,null,cls);
 node.classList.add('trial-sprite');node.setAttribute('aria-hidden','true');
 if(info?.species.id){node.dataset.sprite=info.species.id;node.dataset.spriteUrls=JSON.stringify(trialSpriteUrls(info.species));}
 const fallback=shellNode('span',null,info?.species.num>0?'#'+String(info.species.num).padStart(3,'0'):'—','trial-sprite-fallback');node.append(fallback);
 attachTrialSprite(node);return node;
}
function attachTrialSprite(node){
 const id=node.dataset.sprite,s=trialShell;
 if(!id||!s?.spriteManifestReady||node.querySelector('img')||node.dataset.failed)return;
 const urls=[];
 if(s.spriteIds.has(id))urls.push('/trial-sprite/'+encodeURIComponent(id)+'.png');
 if(s.remoteSprites)urls.push(...JSON.parse(node.dataset.spriteUrls||'[]'));
 if(!urls.length)return;
 const image=element('img');image.alt='';image.decoding='async';image.loading='lazy';image.referrerPolicy='no-referrer';
 image.onload=()=>{if(node.contains(image))node.classList.add('has-sprite');};
 function next(){
  if(!node.contains(image))return;
  node.classList.remove('has-sprite');
  const url=urls.shift();
  if(url){image.src=url;return;}
  node.dataset.failed='1';image.remove();
 }
 image.onerror=next;node.append(image);next();
}
function trialRemoteSpritePreference(){
 try{return localStorage.getItem('team-lab-remote-sprites')!=='off';}catch{return true;}
}
function setTrialRemoteSprites(enabled){
 const s=trialShell;if(!s)return;s.remoteSprites=enabled;
 try{localStorage.setItem('team-lab-remote-sprites',enabled?'on':'off');}catch{}
 for(const node of document.querySelectorAll('[data-sprite]')){
  node.querySelector('img')?.remove();delete node.dataset.failed;node.classList.remove('has-sprite');attachTrialSprite(node);
 }
 updateTrialSpriteStatus();
}
function updateTrialSpriteStatus(){
 const s=trialShell;if(!s)return;
 $('trial-sprite-status').textContent=s.spriteIds.size+' PNGs locales · '+(s.remoteSprites?'Showdown + excepciones I5b activados':'solo imágenes locales')+(s.spriteManifestReady?'':' · consultando archivos locales…');
}
function trialBuildAudit(draft){
 try{return nativeKnowledge.auditTeam(draft);}catch{return null;}
}
function renderTrialEditorStats(){
 const s=trialShell,root=$('trial-editor-build-summary');if(!s?.edited||!root)return;
 const draft=nativeDraft(),slot=s.edited.index,row=trialBuildAudit(draft)?.rows[slot],member=draft.members[slot];
 const values=Object.values(member.points),valid=values.every(v=>Number.isInteger(v)&&v>=0&&v<=32),total=valid?values.reduce((a,b)=>a+b,0):null;
 root.replaceChildren();root.dataset.status=row&&!row.errors.length&&!row.unknown.length?'projected':'incomplete';
 const caption=shellNode('div',null,null,'trial-editor-stat-heading');
 caption.append(element('strong','Stat Points · '+(total===null?'—':total)+' / 66'),element('small',total===null?'Valores inválidos':total>66?'Excede presupuesto':66-total+' disponibles'));
 root.append(caption);
 const progress=element('progress');progress.max=66;progress.value=total===null?0:Math.min(66,total);progress.setAttribute('aria-label','Stat Points asignados');root.append(progress);
 if(root.dataset.status!=='projected'||!row.build){root.append(element('p','Completá la build para ver las estadísticas proyectadas.'));return;}
 const table=element('table'),head=element('thead'),tr=element('tr'),body=element('tbody');
 for(const key of ['Forma',...nativeStats])tr.append(element('th',key));head.append(tr);table.append(head,body);
 for(const [label,stats] of [['Base',row.build.stats],...(row.build.mega?[['Mega',row.build.mega.stats]]:[])]){
  const line=element('tr');line.append(element('th',label),...nativeStats.map(k=>element('td',String(stats[k]))));body.append(line);
 }
 root.append(table,element('small','Stats proyectados de la build · sin campo, stages ni modificadores. No certifica legalidad.'));
}
function refreshTrialCards(){
 if(!trialShell||!nativeKnowledge||nativeSlots.length!==6)return;
 const root=$('trial-roster');root.replaceChildren();
 const draft=nativeDraft(),audit=trialBuildAudit(draft);
 for(const [i,m] of draft.members.entries()){
  const card=shellNode('article',null,null,'trial-mon'),head=shellNode('div',null,null,'trial-mon-head');
  const info=nativeKnowledge.getOptions(m.name),check=audit?.rows[i];
  card.dataset.buildState=check&&!check.errors.length&&!check.unknown.length?'projected':'incomplete';
  head.append(shellNode('h3',null,m.name||'Slot '+(i+1)));
  for(const t of info?.species.types??[]){const badge=shellNode('span',null,t,'trial-type');badge.dataset.type=t.toLowerCase();head.append(badge);}
  if(m.megaForm)head.append(shellNode('span',null,'Mega candidate','trial-mega'));
  head.append(shellButton('trial-edit-'+i,'Edit',()=>openTrialEditor(i)));
  const layout=shellNode('div',null,null,'trial-mon-layout'),rail=shellNode('div',null,null,'trial-mon-identity'),copy=shellNode('div',null,null,'trial-mon-copy');
  rail.setAttribute('aria-hidden','true');
  if(info?.species.types[0])rail.dataset.type=info.species.types[0].toLowerCase();
  const megaArt=info?.megas.some(x=>x.form.name===m.megaForm&&x.item.name===m.item)?m.megaForm:m.name;
  rail.append(element('small','SLOT '+String(i+1).padStart(2,'0')),trialSprite(megaArt,'trial-roster-art'),element('span',info?.species.types.join(' / ')||'Sin especie'));
  layout.append(rail,copy);card.append(layout);copy.append(head);
  const fields=shellNode('div',null,null,'trial-mon-meta');
  const value=(label,value)=>{const p=shellNode('div',null,null,'trial-field');p.append(element('small',label),element('strong',value||'—'));return p;};
  fields.append(value(m.megaForm?'Mega Stone':'Item',m.item),value('Ability',[m.ability,m.megaAbility].filter(Boolean).join(' → ')),value('Nature',m.nature),value('SP '+(Object.values(m.points).every(Number.isFinite)?Object.values(m.points).reduce((a,b)=>a+b,0):'—')+'/66',Object.entries(m.points).filter(([k,v])=>v).map(([k,v])=>v+' '+k).join(' / ')));
  copy.append(fields);
  const moves=shellNode('div',null,null,'trial-moves');
  for(const move of m.moves){
   const n=shellNode('span',null,move||'—','trial-move'),data=info?.moves.find(x=>x.name===move);
   if(data)n.dataset.type=data.type.toLowerCase();moves.append(n);
  }
  copy.append(moves);root.append(card);
 }
 const valid=audit?.rows.filter(r=>!r.errors.length&&!r.unknown.length).length??0;
 const status=$('trial-build-check');status.dataset.audit=audit?.projectionCheck??'unknown';
 status.textContent=valid+'/6 builds proyectadas · '+(audit?.projectionCheck==='pass'?'equipo apto para Analyze':'revisá errores o datos faltantes')+' · no certifica legalidad';
 syncTrialDraftState();syncTrialDraftControls();
}
function openTrialEditor(i){
 const s=trialShell;if(!s||s.dialog.open||nativeDecisionBusy||nativeSaving||nativeDraftBusy)return;
 const panel=$('native-members').children[i];if(!panel)return;
 s.edited={panel,index:i,before:nativeDraft().members[i]};s.dialogBody.append(panel);panel.open=true;
 const f=nativeSlots[i];
 for(const [field,input] of [['name',f.name],...f.moves.map((m,j)=>['move-'+j,m])]){
  if(!input.closest('.trial-editor-search'))installTrialSelectSearch(input,'trial-editor-search-'+i+'-'+field,'Buscar '+(field==='name'?'especie':'movimiento'),'trial-editor-search');
 }
 for(const input of panel.querySelectorAll('input[type=search]')){input.value='';input.dispatchEvent(new Event('input'));}
 $('trial-editor-error').textContent='';
 s.dialog.returnValue='cancel';
 $('trial-editor-title').textContent='Edit · '+(nativeSlots[i].name.value||'Slot '+(i+1));
 renderTrialEditorStats();s.dialog.showModal();
}
function syncTrialConfiguration(){
 const s=trialShell;if(!s)return;
 const selected=$('native-engine-revision').value;
 const label=({'native-decision-m16-v1':'M16 · control','native-decision-m23-v1':'M23 · candidato','native-decision-m31-v1':'M31 · experimental'})[selected]??'Motor no reconocido';
 $('product-version').textContent='Competitive Trial '+s.state.trialVersion+' · '+label+' · datos locales';
 const config=$('trial-config-context');if(!config)return;
 const season=$('native-season').value.trim();
 const workers=nativeUnifiedRevision(selected)?Number($('native-workers').value):0;
 config.textContent=(season||'Season pendiente')+' / '+$('native-regulation').value+' · '+label+' · '+(workers?workers+' workers':'secuencial')+' · Learning inactivo';
}
function initTrialShell(state){
 if(trialShell)return;
 const main=document.querySelector('main'),header=main.querySelector('header');
 const nav=shellNode('nav','trial-nav',null,'trial-nav');nav.setAttribute('aria-label','Principal');
 const views={},buttons={};
 for(const [key,label] of [['battle','Battle'],['log','Log'],['stats','Stats'],['settings','Settings'],['damage','Damage']]){
  views[key]=shellNode('div','trial-view-'+key,null,'trial-view');views[key].hidden=true;
  buttons[key]=shellButton('trial-nav-'+key,label,()=>showTrialView(key));nav.append(buttons[key]);main.append(views[key]);
 }
 header.append(nav);
 const battle=views.battle,stepNav=shellNode('nav','trial-steps',null,'trial-steps');stepNav.setAttribute('aria-label','Battle');
 const steps=[],stepButtons=[];
 for(const [i,label] of ['Your team','Opponent preview','Recommendation'].entries()){
  const b=shellButton('trial-step-'+i,(i+1)+'  '+label,()=>showTrialStep(i));stepNav.append(b);stepButtons.push(b);
  const panel=shellNode('div','trial-stage-'+i,null,'trial-stage');steps.push(panel);
 }
 battle.append(stepNav,...steps);
 const own=$('native-builder'),rival=$('native-decision');
 const recommendation=shellNode('section','trial-recommendation');recommendation.append(element('h2','3. Recommendation'),shellNode('div','trial-bring-cards',null,'trial-bring-cards'),$('native-analysis-result'));
 const bringHeading=shellNode('h3','trial-bring-heading','Bring 4 · recomendación original','trial-bring-heading');
 const alternatives=shellNode('div','trial-alternatives',null,'trial-alternatives');
 recommendation.querySelector('#trial-bring-cards').after(alternatives);
 const selected=shellNode('p','trial-live-selection',null,'trial-live-selection');alternatives.after(selected);
 recommendation.querySelector('#trial-bring-cards').before(bringHeading);
 const previewReads=recommendation.querySelector('#native-preview-reads').closest('details');
 previewReads.open=true;
 previewReads.classList.add('trial-preview-plan');
 previewReads.querySelector('summary').textContent='T1 de la recomendación original · hipótesis rival (no revelada)';
 const resultStatus=$('native-analysis-status');
 // Keep the original progress node visible in the opponent stage until
 // analysis completes; copy only its text into recommendation.
 const resultMirror=shellNode('p','trial-recommendation-status',null,'muted');recommendation.prepend(resultMirror);
 new MutationObserver(()=>{resultMirror.textContent=resultStatus.textContent;}).observe(resultStatus,{childList:true,characterData:true,subtree:true});
 steps[0].append(own);steps[1].append(rival);steps[2].append(recommendation);
 // Keep detailed selection and evidence available, but outside the
 // immediate tactical reading path.
 for(const [id,label] of [['native-selection','Decision details · coverage and control'],['native-prior-evidence','Prior evidence · exact build'],['native-live-evidence','Prior evidence · exact plans']]){
  const node=$(id),details=shellNode('details','trial-detail-'+id);
  details.append(element('summary',label));node.replaceWith(details);details.append(node);
 }
 // Show the existing conditional plan before technical ranking, without
 // changing its picker, hypotheses, score or journal requirements.
 const analysisRoot=$('native-analysis-result');
 const original=shellNode('div','trial-original-lineup',null,'trial-original-lineup');
 original.append(bringHeading,$('trial-bring-cards'));
 const overview=shellNode('div','trial-briefing-overview',null,'trial-briefing-overview');
 overview.append(original,previewReads);
 analysisRoot.prepend(overview,alternatives,selected,$('native-record-preview'));
 const progress=shellNode('div','trial-briefing-progress',null,'trial-briefing-progress');progress.hidden=true;
 const progressLabel=shellNode('span','trial-briefing-progress-label');progressLabel.setAttribute('role','status');
 progress.append(progressLabel,$('native-save-preview'),shellButton('trial-briefing-jump','Ir al siguiente paso',trialJumpToControl));
 analysisRoot.before(progress);
 const liveInputs=$('native-live-inputs');
 const revealPanel=shellNode('div','trial-reveal-panel',null,'trial-reveal-panel');
 revealPanel.hidden=true;revealPanel.append(element('h3','Select the revealed rival lead'),shellNode('p','trial-reveal-count',null,'muted'),shellNode('div','trial-reveal-cards',null,'trial-reveal-cards'));
 liveInputs.before(revealPanel);
 // Keep the actual reveal and adapted T1 together, before the technical
 // ranking and diagnostic tools. Reparent, never duplicate a control.
 const liveTitle=Array.from(analysisRoot.children).find(n=>n.tagName==='H3'&&n.textContent.startsWith('Live T1'));
 const liveIntro=liveTitle?.nextElementSibling;
 if(!liveTitle||liveIntro?.tagName!=='P')throw Error('Falta el bloque Live T1');
 const liveSection=shellNode('div','trial-live-workspace',null,'trial-live-workspace');
 liveSection.append(liveTitle,liveIntro,revealPanel,liveInputs,$('native-adapt'),$('native-export-analysis'),$('native-live-result'),$('native-record-live'));
 $('native-record-preview').after(liveSection);
 const manual=shellNode('details','trial-manual-reveal');manual.append(element('summary','Manual rival lead selection'),$('native-reveal-1').closest('label'),$('native-reveal-2').closest('label'));liveInputs.append(manual);

 own.querySelector('h2').textContent='1. Choose your team';
 rival.querySelector('h2').textContent='2. Opponent preview';
 const heading=shellNode('div','trial-team-heading',null,'trial-team-heading');
 heading.append(shellNode('p','trial-build-check',null,'muted'),shellNode('p','trial-draft-state',null,'muted'));
 const roster=shellNode('div','trial-roster',null,'trial-roster');
 const library=shellNode('div','trial-team-library',null,'trial-team-library');
 const picker=shellNode('div','trial-team-controls',null,'trial-team-controls');
 for(const node of [$('native-name').closest('label'),$('native-clone-panel'),$('native-import').closest('label'),$('native-saved-drafts')])picker.append(node);
 own.insertBefore(library,$('native-members'));own.insertBefore(picker,$('native-members'));
 // Team cards are the main selection path; keep the lower-level
 // selectors available in one disclosure instead of showing duplicates.
 const sources=shellNode('details','trial-team-sources');
 sources.append(element('summary','Import / saved revisions'));
 const saved=$('native-saved-drafts'),save=$('native-save-draft'),savedStatus=$('native-saved-status');
 if(!saved.hidden)picker.append(save,savedStatus);
 picker.append($('native-export'));
 const findLabel=element('label','Buscar en equipos guardados'),find=shellNode('input','trial-team-search');find.type='search';find.placeholder='Nombre de equipo o revisión';find.oninput=()=>filterTrialLibrary();findLabel.append(find);
 sources.append(findLabel,$('native-clone-panel'),$('native-import').closest('label'),saved);
 own.insertBefore(sources,$('native-members'));
 own.insertBefore(heading,$('native-members'));own.insertBefore(roster,$('native-members'));
 $('native-members').hidden=true;
 const dialog=shellNode('dialog','trial-editor',null,'trial-dialog'),dialogBody=shellNode('div','trial-editor-body');
 const dialogHeader=shellNode('div',null,null,'trial-editor-header');dialogHeader.append(shellNode('h2','trial-editor-title'),shellButton('trial-editor-close','Save changes',()=>finishTrialEdit(true),'trial-primary'),shellButton('trial-editor-cancel','Cancel',()=>finishTrialEdit(false)));
 dialog.append(dialogHeader,shellNode('p','trial-editor-error',null,'invalid-budget'),shellNode('div','trial-editor-build-summary',null,'trial-editor-build-summary'),dialogBody);
 dialog.addEventListener('input',e=>{if(e.target.matches('input:not([type=search])'))renderTrialEditorStats();});
 dialog.addEventListener('change',e=>{if(e.target.matches('input:not([type=search]),select'))renderTrialEditorStats();});dialog.setAttribute('aria-labelledby','trial-editor-title');main.append(dialog);
 dialog.addEventListener('cancel',e=>{e.preventDefault();finishTrialEdit(false);});
 dialog.addEventListener('close',()=>{
  // Browser Escape and programmatic close both roll back unless committed.
  if(trialShell.edited)restoreTrialEditor(false);
 });
 // Import/save/clone retain their existing validation. Technical audit
 // and matchup setup stay accessible without taking over the main view.
 const technical=shellNode('details','trial-team-tools');
 const intro=Array.from(own.querySelectorAll(':scope > p')).find(p=>p.id!=='native-provenance');
 const matchup=Array.from(own.querySelectorAll(':scope > details')).find(p=>p.querySelector('#native-matchup'));
 if(!matchup)throw Error('Falta la preparación de escenarios');
 technical.append(element('summary','Build check · cobertura y herramientas'),intro,$('native-audit'),$('native-profile'),$('native-profile-result'),matchup);
 own.insertBefore(technical,$('native-result'));
 const teamFooter=shellNode('div','trial-team-footer',null,'trial-stage-footer');
 const next=shellButton('trial-continue','Continue to opponent →',()=>{try{const r=nativeKnowledge.auditTeam(nativeDraft());if(r.projectionCheck!=='pass'){ $('trial-build-check').textContent='Revisá el equipo: '+[...r.errors,...r.unknown].slice(0,3).join(' · ');return;}showTrialStep(1);}catch(e){$('trial-build-check').textContent=e.message;}},'trial-primary');
 teamFooter.append(element('small','Auditá las seis builds antes de continuar.'),next);heading.after(teamFooter);
 const rivalFields=$('native-rivals');rivalFields.classList.add('trial-rival-grid');
 const rivalRead=shellNode('section','trial-rival-read',null,'trial-rival-read');
 rivalRead.append(element('h3','Opponent readout'),shellNode('p','trial-rival-check',null,'muted'),shellNode('p','trial-rival-evidence',null,'muted'),shellNode('div','trial-rival-threats',null,'trial-rival-threats'));
 rivalFields.after(rivalRead);
 const oldClear=$('native-rival-clear').onclick;$('native-rival-clear').onclick=()=>{oldClear();refreshTrialRivalCards();};
 rivalFields.addEventListener('change',refreshTrialRivalCards);
 for(let i=0;i<6;i++)installTrialSearch($('native-rival-'+i),i);
 const oldPaste=$('native-apply-preview').onclick;$('native-apply-preview').onclick=()=>{oldPaste();refreshTrialRivalCards();if($('native-paste-status').textContent==='Seis rivales cargados.')$('native-apply-preview').closest('details').open=false;};
 const oldDraft=$('native-rival-draft').onchange;$('native-rival-draft').onchange=async()=>{await oldDraft();refreshTrialRivalCards();};
 const oldNext=$('native-next-match').onclick;$('native-next-match').onclick=()=>{oldNext();refreshTrialRivalCards();};
 const rivalFooter=shellNode('div','trial-opponent-footer',null,'trial-stage-footer');
 const rivalActions=shellNode('div',null,null,'trial-opponent-actions');
 rivalActions.append(shellButton('trial-back-team','← Your team',()=>showTrialStep(0)),$('native-next-match'),$('native-cancel'),$('native-analyze'));
 rivalFooter.append(rivalActions,$('native-analysis-status'));rivalFields.after(rivalFooter);
 const draftOptions=shellNode('details','trial-rival-draft-options');
 draftOptions.append(element('summary','Draft rival opcional · datos aportados'),$('native-rival-draft').closest('label'),$('native-rival-clear'));
 rivalRead.after(draftOptions);draftOptions.after($('native-rival-status'));
 const brief=shellNode('div','trial-briefing-view');
 while(recommendation.firstChild)brief.append(recommendation.firstChild);
 const register=shellNode('div','trial-register-view');register.hidden=true;
 const registerStatus=shellNode('p','trial-register-journal-status',null,'muted');
 const feedbackStatus=brief.querySelector('#native-feedback-status');
 new MutationObserver(()=>{registerStatus.textContent=feedbackStatus.textContent;}).observe(feedbackStatus,{childList:true,characterData:true,subtree:true});
 register.append(shellNode('div','trial-register-context'),registerStatus,brief.querySelector('#native-feedback-panel'));
 const subnav=shellNode('nav','trial-battle-subviews',null,'trial-subnav');subnav.setAttribute('aria-label','Recommendation workspace');
 subnav.append(shellButton('trial-subview-briefing','Battle briefing',()=>trialSetBattleSubview('briefing')),shellButton('trial-subview-register','Quick T1 / Register',()=>trialSetBattleSubview('register')));
 recommendation.append(subnav,brief,register,shellButton('trial-back-preview','← Opponent preview',()=>showTrialStep(1)),
  shellButton('trial-new-match','Nueva partida',()=>{if(nativeDecisionBusy||nativeSaving)return;$('native-next-match').click();if(!nativeAnalysis)showTrialStep(1);},'trial-primary'));
 const history=shellNode('section','trial-native-log');const quickLog=shellNode('nav','trial-log-quick',null,'trial-subnav');quickLog.setAttribute('aria-label','Filtrar sesiones por estado');
 for(const [key,label] of [['','Todas'],['preview','Sin reveal'],['reveal','Feedback pendiente'],['feedback','Finalizadas']])quickLog.append(shellButton('trial-log-quick-'+(key||'all'),label,()=>{$('trial-log-phase').value=key;loadTrialLog(0);}));
 history.append(element('h2','Log · partidas nativas'),quickLog,shellNode('div','trial-log-filters',null,'fields'),shellNode('p','trial-log-status'),shellNode('div','trial-log-table',null,'table-scroll'),shellNode('div','trial-log-pages',null,'trial-pagination'),$('native-journal-history'));const logTabs=shellNode('nav','trial-log-sources',null,'trial-subnav');logTabs.setAttribute('aria-label','Historial');
 logTabs.append(shellButton('trial-log-native','Native sessions',()=>showTrialLogSource('native')),shellButton('trial-log-legacy','Legacy backup',()=>showTrialLogSource('legacy')));views.log.append(logTabs,history,$('legacy-data'));
 $('trial-log-legacy').disabled=!state.backup;
 const recent=shellNode('details','trial-recent-sessions');recent.append(element('summary','Acceso rápido a sesiones recientes'));
 recent.append($('native-history').closest('.fields'),$('native-refresh-history'),$('native-review-session'),$('native-history-status'));
 $('native-journal-history').prepend(recent);
 const stats=shellNode('section','trial-stats');
 const sourceNav=shellNode('nav','trial-stats-sources',null,'trial-subnav');sourceNav.setAttribute('aria-label','Fuentes de estadísticas');
 for(const [key,label] of [['both','Ambas fuentes (separadas)'],['native','Native'],['legacy','Legacy']]){
  const b=shellButton('trial-stats-source-'+key,label,()=>setTrialStatsView('source',key));b.disabled=key==='legacy'&&!state.backup;sourceNav.append(b);
 }
 const categoryNav=shellNode('nav','trial-stats-categories',null,'trial-subnav');categoryNav.setAttribute('aria-label','Categorías de estadísticas');
 for(const [key,label] of [['overview','Summary'],['teams','Teams'],['pokemon','Pokémon'],['leads','Leads'],['matchups','Rivals / Matchups'],['feedback','Feedback']]){
  categoryNav.append(shellButton('trial-stats-category-'+key,label,()=>setTrialStatsView('category',key)));
 }
 const nativeStatsPanel=shellNode('div','trial-stats-native-panel',null,'trial-stats-source-panel'),legacyStatsPanel=shellNode('div','trial-stats-legacy-panel',null,'trial-stats-source-panel');
 nativeStatsPanel.append(element('h3','Native · registros del motor independiente'),shellNode('div','trial-stats-filters',null,'fields'),shellNode('div','trial-stats-grid',null,'trial-stats-grid'),shellNode('div','trial-native-breakdown',null,'trial-native-breakdown'),shellNode('p','trial-stats-native-empty',null,'muted'));
 legacyStatsPanel.append(element('h3','Legacy · backup original (solo lectura)'),shellNode('div','trial-legacy-stats-filters',null,'fields'),shellNode('div','trial-legacy-stats-grid',null,'trial-stats-grid'),shellNode('div','trial-legacy-breakdown',null,'trial-native-breakdown'),shellNode('p','trial-stats-legacy-empty',null,'muted'));
 stats.append(element('h2','Stats · evidencia registrada'),sourceNav,categoryNav,shellNode('p','trial-stats-status'),nativeStatsPanel,legacyStatsPanel);views.stats.append(stats);
 const settings=shellNode('section','trial-settings');settings.append(element('h2','Settings · motor y datos'),shellNode('p','trial-config-context',null,'trial-config-context'));
 const configFields=shellNode('div','trial-config-fields',null,'fields');
 for(const id of ['native-season','native-regulation','native-engine-revision','native-workers']){
  const control=$(id);configFields.append(control.closest('label'));
 }
 const enginePanel=shellNode('article','trial-settings-engine',null,'trial-settings-card');
 enginePanel.append(element('h3','Motor de decisión'),configFields,$('native-engine-description'),element('p','Learning permanece inactivo. Cambiar configuración invalida el análisis actual, sin reescribir sesiones guardadas.'));
 const catalogPanel=shellNode('article','trial-settings-catalog',null,'trial-settings-card');
 catalogPanel.append(element('h3','Catálogo y almacenamiento'),$('native-provenance'),element('p','Catálogo proyectado · legalidad oficial desconocida. Journal y revisiones nativas locales; no cifrado automático.'));
 const backup=state.backup,backupInfo=shellNode('div','trial-backup-manifest',null,'trial-backup-manifest');
 backupInfo.append(element('strong',backup?'Backup legacy · solo lectura':'Sin backup legacy configurado'));
 if(backup)backupInfo.append(element('p','Engine '+backup.engine+' · Schema '+backup.schema+' · '+backup.teams+' equipos · '+backup.logs+' partidas'),element('small','SHA-256 '+backup.sha256));
 catalogPanel.append(backupInfo,document.querySelector('.notice'));
 const spritePanel=shellNode('article','trial-settings-sprites',null,'trial-settings-card');
 spritePanel.append(element('h3','Sprites · estilo I5b'),element('p','Primero PNGs locales en private/sprites. Si faltan, se solicitan imágenes a Pokémon Showdown y las excepciones de I5b (GameWith y PokeAPI/GitHub). Esas fuentes reciben tu IP y el nombre/ID de la imagen, no el backup ni datos de builds; no se envía referrer.'),shellNode('p','trial-sprite-status','Consultando imágenes…','muted'));
 const spriteLabel=element('label','Cargar sprites desde internet'),spriteToggle=shellNode('input','trial-remote-sprites');
 spriteToggle.type='checkbox';spriteToggle.checked=trialRemoteSpritePreference();spriteToggle.onchange=()=>setTrialRemoteSprites(spriteToggle.checked);
 spriteLabel.prepend(spriteToggle);spriteLabel.classList.add('trial-sprite-toggle');spritePanel.append(spriteLabel);
 settings.append(enginePanel,catalogPanel,spritePanel);
 views.settings.append(settings,$('data-export'));
 const toolsNav=shellNode('nav','trial-tool-nav',null,'trial-subnav');toolsNav.setAttribute('aria-label','Calculadoras');
 toolsNav.append(shellButton('trial-tool-damage','Damage',()=>setTrialTool('damage')),shellButton('trial-tool-speed','Speed tiers',()=>setTrialTool('speed')));
 views.damage.append(toolsNav,$('damage-tool'),$('speed-tool'));
 main.append(main.querySelector('footer'));
 trialShell={views,nav:buttons,steps,stepButtons,step:0,view:'battle',battleMode:'briefing',tool:'damage',dialog,dialogBody,edited:null,state,statsSerial:0,statsSource:'both',statsCategory:'overview',logSerial:0,logOffset:0,logSource:'native',legacyLoaded:false,teamOverview:[],source:null,cleanDraft:JSON.stringify(nativeDraft()),cleanSource:null,spriteIds:new Set(),spriteManifestReady:false,remoteSprites:spriteToggle.checked};
 $('native-members').addEventListener('change',refreshTrialCards);
 $('native-name').addEventListener('input',()=>setTrialSource(null,null));
 // The modal owns a temporary edit until Save changes. No battle input
 // invalidation, selected source change or dirty-card redraw on Cancel.
 document.body.classList.add('trial-shell');
 initTrialHistoryFilters('log');initTrialHistoryFilters('stats');
 const legacyStats=$('trial-legacy-stats-filters');legacyStats.hidden=!state.backup;
 for(const [key,label] of [['team','Equipo del backup'],['season','Season']])nativeSelect(legacyStats,label,'trial-legacy-stats-'+key,[{value:'',label:'Todos'}]);
 nativeSelect(legacyStats,'Tipo de partida','trial-legacy-stats-matchType',[{value:'',label:'Todos'},{value:'ranked',label:'Ranked registrado'},{value:'calibration',label:'Calibration / Unranked'},{value:'unknown',label:'Sin clasificar'}]);
 legacyStats.addEventListener('change',()=>loadTrialStats());
 syncTrialConfiguration();refreshTrialCards();refreshTrialRivalCards();refreshTrialLibrary();showTrialView('battle');
 new MutationObserver(refreshTrialLibrary).observe($('native-saved-choice'),{childList:true});
 api('trial/teams').then(rows=>{trialShell.teamOverview=rows;refreshTrialLibrary();}).catch(e=>{$('trial-build-check').textContent+=' · historial de equipos no disponible';});
 api('trial/sprites').then(ids=>{trialShell.spriteIds=new Set(ids);}).catch(()=>{}).finally(()=>{
  trialShell.spriteManifestReady=true;for(const n of document.querySelectorAll('[data-sprite]'))attachTrialSprite(n);updateTrialSpriteStatus();
 });
}
const registerLabels={none:'Sin Register',draft:'Borrador',final:'Finalizado',correction:'Corregido'};
const trialLabels={preview:'Preview',reveal:'Reveal sin feedback',feedback:'Feedback registrado',win:'Victoria',loss:'Derrota',unknown:'Sin evaluar',pending:'Sin feedback',yes:'Sí',partial:'Parcial',no:'No',primary:'Principal',alternative:'Alternativa',own:'Propio'};
function initTrialHistoryFilters(view){
 const root=$('trial-'+view+'-filters');
 for(const [key,label] of [['team','Equipo (nombre registrado)'],['season','Season'],['revision','Motor']])nativeSelect(root,label,'trial-'+view+'-'+key,[{value:'',label:'Todos'}]);
 if(view==='log'){
  nativeSelect(root,'Estado','trial-log-phase',['preview','reveal','feedback'].map(value=>({value,label:trialLabels[value]})));
  nativeSelect(root,'Register','trial-log-registerState',['none','draft','final','correction'].map(value=>({value,label:registerLabels[value]})));
  nativeSelect(root,'Resultado','trial-log-result',['win','loss','unknown','pending'].map(value=>({value,label:trialLabels[value]})));
  root.addEventListener('change',()=>loadTrialLog(0));
 }else root.addEventListener('change',()=>loadTrialStats());
}
function syncTrialTool(){
 const s=trialShell;if(!s)return;
 for(const key of ['damage','speed']){
  $(key+'-tool').hidden=key!==s.tool;
  $('trial-tool-'+key).setAttribute('aria-current',key===s.tool?'page':'false');
 }
}
function setTrialTool(key){
 if(!trialShell||!['damage','speed'].includes(key))return;
 trialShell.tool=key;showTrialView('damage');syncTrialTool();
}
function trialFilters(view){
 return Object.fromEntries((view==='log'?['team','season','revision','phase','result','registerState']:['team','season','revision']).map(k=>[k,$('trial-'+view+'-'+k).value]));
}
function trialFilterChoices(view,report){
 for(const k of ['team','season','revision']){
  const select=$('trial-'+view+'-'+k),prev=select.value;
  options(select,[{value:'',label:'Todos'},...report.filters[k].map(value=>({value,label:value}))]);
  select.value=report.filters[k].includes(prev)?prev:'';
 }
}
function showTrialLogSource(source){
 const s=trialShell;if(!s||source==='legacy'&&!s.state.backup)return;
 s.logSource=source;
 $('trial-native-log').hidden=source!=='native';$('legacy-data').hidden=source!=='legacy';
 for(const key of ['native','legacy'])$('trial-log-'+key).setAttribute('aria-current',key===source?'page':'false');
 if(source==='native')loadTrialLog(s.logOffset);
 else if(!s.legacyLoaded){legacyLoad(0).then(()=>{s.legacyLoaded=true;syncLegacyNext();}).catch(e=>$('legacy-summary').textContent=e.message);}
}
function refreshTrialLogAfterJournal(){
 if(trialShell?.view==='log'&&trialShell.logSource==='native')loadTrialLog(trialShell.logOffset);
}
async function loadTrialLog(offset){
 const s=trialShell,serial=++s.logSerial,root=$('trial-log-table'),status=$('trial-log-status'),pages=$('trial-log-pages');
 status.textContent='Consultando partidas…';root.replaceChildren();pages.replaceChildren();
 for(const b of $('trial-log-quick').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.id==='trial-log-quick-'+($('trial-log-phase').value||'all')));
 try{
  const r=await api('trial/history',{offset,limit:25,...trialFilters('log')});
  if(serial!==s.logSerial)return;
  trialFilterChoices('log',r);s.logOffset=offset;
  status.textContent=r.matched+' de '+r.total+' sesiones nativas · '+(r.rows.length?offset+1+'–'+(offset+r.rows.length):'sin registros')+' · sin mezclar legacy';
  const table=element('table'),head=element('thead'),tr=element('tr'),body=element('tbody');
  for(const name of ['Fecha / Season','Equipo / Motor','Rivales','Estado','Register','Resultado','S / L / T','Detalle'])tr.append(element('th',name));head.append(tr);table.append(head,body);
  for(const row of r.rows){
   const t=element('tr');
   t.dataset.phase=row.phase;t.dataset.result=row.result;
   for(const value of [row.availableAt.slice(0,16).replace('T',' ')+' UTC / '+row.season,row.team+' · '+row.revision,row.rivals.join(' / '),trialLabels[row.phase],(registerLabels[row.registerState]??'Sin Register')+(row.registerRevision?' · r'+row.registerRevision+' · '+row.registerTurns+' T'+(row.actualSelectionConfirmed?' · selección confirmada':''):''),trialLabels[row.result],[row.selection,row.lead,row.turn].map(k=>trialLabels[k]??'—').join(' / ')])t.append(element('td',value));
   const cell=element('td'),button=shellButton(null,row.phase==='preview'?'Ver / reanudar':row.phase==='reveal'?'Ver / feedback':'Ver',()=>{
    const select=$('native-history');if(!Array.from(select.options).some(o=>o.value===row.id))select.append(new Option(row.team+' · '+row.availableAt,row.id));
    select.value=row.id;$('native-review-session').click();$('native-review-result').scrollIntoView({block:'start'});
   });button.setAttribute('aria-label',button.textContent+' · '+row.team+' · '+row.availableAt);cell.append(button);t.append(cell);body.append(t);
  }
  if(!r.rows.length)root.append(element('p','No hay sesiones para estos filtros.'));
  root.append(table);
  const back=shellButton('trial-log-prev','← Anterior',()=>loadTrialLog(Math.max(0,offset-25))),next=shellButton('trial-log-next','Siguiente →',()=>loadTrialLog(r.nextOffset));
  back.disabled=offset===0;next.disabled=r.nextOffset===null;pages.append(back,next);
 }catch(e){if(serial===s.logSerial)status.textContent=e.message;}
}
function setTrialStatsView(kind,value){
 const s=trialShell;if(!s)return;
 if(kind==='source'&&['both','native','legacy'].includes(value)&&(value!=='legacy'||s.state.backup))s.statsSource=value;
 else if(kind==='category'&&['overview','teams','pokemon','leads','matchups','feedback'].includes(value))s.statsCategory=value;
 else return;
 syncTrialStatsView();
}
function syncTrialStatsView(){
 const s=trialShell;if(!s)return;
 for(const [kind,current] of [['source',s.statsSource],['category',s.statsCategory]])for(const b of $('trial-stats-'+(kind==='source'?'sources':'categories')).querySelectorAll('button'))b.setAttribute('aria-current',b.id==='trial-stats-'+kind+'-'+current?'page':'false');
 for(const source of ['native','legacy']){
  const panel=$('trial-stats-'+source+'-panel'),empty=$('trial-stats-'+source+'-empty');
  panel.hidden=s.statsSource!=='both'&&s.statsSource!==source;
  const cards=[...panel.querySelectorAll('[data-stats-category]')];
  for(const card of cards)card.hidden=card.dataset.statsCategory!==s.statsCategory;
  const any=cards.some(c=>!c.hidden);
  empty.textContent=any||!cards.length?'':'No hay una vista de esta categoría en esta fuente.';
  empty.hidden=!empty.textContent;
 }
}
function trialStatCard(root,title,rows,bars=null,category='overview'){
 const card=shellNode('article',null,null,'trial-stat-card');card.dataset.statsCategory=category;card.append(element('h3',title));
 if(bars){
  const total=bars.reduce((n,[,v])=>n+v,0),track=shellNode('div',null,null,'trial-stat-track');
  track.setAttribute('role','img');track.setAttribute('aria-label',bars.map(([k,v])=>(trialLabels[k]??k)+': '+v).join(', '));
  if(total)for(const [key,value] of bars){if(!value)continue;const segment=shellNode('span',null,null,'trial-stat-segment');segment.dataset.outcome=key;segment.style.flexGrow=String(value);track.append(segment);}
  card.append(track,element('small',total+' registros'));
 }
 for(const [key,value] of rows){const line=shellNode('div',null,null,'trial-stat-line');line.append(element('span',trialLabels[key]??key),element('strong',String(value)));card.append(line);}
 if(!rows.length)card.append(element('p','Sin registros'));
 root.append(card);
}
const trialWinRate=(w,l)=>w+l?Math.round(100*w/(w+l))+'%':'—';
const trialCounts=(obj,keys)=>keys.map(k=>[k,obj[k]??0]);
async function loadTrialStats(){
 const s=trialShell,serial=++s.statsSerial,root=$('trial-stats-grid'),oldRoot=$('trial-legacy-stats-grid'),status=$('trial-stats-status');
 status.textContent='Consultando registros locales…';root.replaceChildren();oldRoot.replaceChildren();$('trial-native-breakdown').replaceChildren();$('trial-legacy-breakdown').replaceChildren();
 try{
  const legacyFilters=Object.fromEntries(['team','season','matchType'].map(k=>[k,$('trial-legacy-stats-'+k).value]));
  const [native,legacy]=await Promise.all([api('trial/history',{offset:0,limit:1,analytics:true,...trialFilters('stats')}),s.state.backup?api('data/history',{offset:0,limit:1,analytics:true,...legacyFilters}):null]);
  if(serial!==s.statsSerial)return;
  trialFilterChoices('stats',native);
  const n=native.results,results=trialCounts(n,['win','loss','unknown','pending']);
  trialStatCard(root,'Native · resultados registrados',[['Sesiones',native.matched],['Win rate',trialWinRate(n.win??0,n.loss??0)],['W/L conocidos',(n.win??0)+(n.loss??0)],...results],results);
  trialStatCard(root,'Estado de sesiones',trialCounts(native.phases,['preview','reveal','feedback']));
  for(const [k,v] of Object.entries(native.feedback)){
   const labels=k==='plan'?['primary','alternative','own','unknown']:['yes','partial','no','unknown'],rows=trialCounts(v,labels);
   trialStatCard(root,{selection:'SelectionWorked',lead:'LeadWorked',turn:'TurnWorked',adherence:'Adherencia',plan:'Plan usado'}[k],rows,rows,'feedback');
  }
  if(native.analytics?.registerQuality){const q=native.analytics.registerQuality;trialStatCard(root,'Register · calidad de evidencia',[['Con timeline',q.withTimeline],['Bring/Lead confirmados',q.confirmedSelection],['Observación manual rival',q.withManualObservations],...Object.entries(q.states).map(([k,v])=>[registerLabels[k]??k,v])],null,'feedback');}
  renderTrialAnalytics(native.analytics);
  if(legacy){
   for(const k of ['team','season']){
    const select=$('trial-legacy-stats-'+k),prev=select.value;
    options(select,[{value:'',label:'Todos'},...legacy.filters[k].map(value=>({value,label:value}))]);select.value=legacy.filters[k].includes(prev)?prev:'';
   }
   const r=legacy.results,other=Object.entries(r).filter(([k])=>!['Victoria','Derrota'].includes(k)).reduce((n,[,v])=>n+v,0);
   const rows=[['win',r.Victoria??0],['loss',r.Derrota??0],['unknown',other]];
   trialStatCard(oldRoot,'Legacy · resultados',[['Partidas',legacy.matched+' / '+legacy.total],['Win rate',trialWinRate(r.Victoria??0,r.Derrota??0)],['W/L conocidos',(r.Victoria??0)+(r.Derrota??0)],...rows],rows);
   for(const [k,v] of Object.entries(legacy.feedback))trialStatCard(oldRoot,k,Object.entries(v),null,'feedback');
   renderLegacyAnalytics(legacy.analytics);
  }else trialStatCard(oldRoot,'Historial legacy',[['Backup','No configurado']]);
  syncTrialStatsView();
  status.textContent='Fuentes separadas. Filtros independientes; mismo nombre no implica misma build. Win rate sobre W/L conocidos. Feedback descriptivo, sin atribución ni Learning.';
 }catch(e){if(serial===s.statsSerial)status.textContent=e.message;}
}

function renderTrialAnalytics(data){
 const root=$('trial-native-breakdown');root.replaceChildren();if(!data)return;
 root.append(element('h3','Native · rendimiento y uso'),element('p',data.sessions+' previews · '+data.reveals+' selecciones registradas en reveal. No prueban ejecución. W/L de feedback conocido; sin atribución y sin mezclar legacy.'));
 const recent=shellNode('div',null,null,'trial-recent-chart');recent.setAttribute('role','img');recent.setAttribute('aria-label','Resultados recientes: '+data.recent.map(v=>trialLabels[v]??v).join(', '));
 for(const value of data.recent){const bar=shellNode('span',null,({win:'W',loss:'L',pending:'—',unknown:'?'})[value]??'?', 'trial-recent-bar');bar.dataset.outcome=value;bar.title=trialLabels[value]??value;recent.append(bar);}
 const recentPanel=shellNode('div',null,null,'trial-stat-recent');recentPanel.dataset.statsCategory='overview';recentPanel.append(element('h3','Últimos '+data.recent.length+' registros (antiguo → reciente)'),recent);root.append(recentPanel);
 const panels=shellNode('div',null,null,'trial-analytics-grid');root.append(panels);
 const table=(title,data,columns,values,category)=>trialAnalyticsTable(panels,title,data,columns,values,category);
 const wl=r=>r.win+'–'+r.loss;
 table('Equipos · nombre registrado',data.teams,['Equipo','Previews','W–L','WR'],r=>[r.name,r.count,wl(r),trialWinRate(r.win,r.loss)],'teams');
 table('Pokémon propios',data.own,['Pokémon','Disponible','Bring','Lead','W–L Bring'],r=>[r.name,r.available,r.count,r.lead,wl(r)],'pokemon');
 table('Leads propios · reveal registrado',data.leads,['Lead','Registros','W–L','WR'],r=>[r.name.join(' + '),r.count,wl(r),trialWinRate(r.win,r.loss)],'leads');
 table('Rivales · encuentros de preview',data.rivals,['Rival','Preview','Lead revelado','W–L preview'],r=>[r.name,r.count,r.revealed,wl(r)],'matchups');
}
function trialAnalyticsTable(panels,title,data,columns,values,category){
  const panel=shellNode('article',null,null,'trial-stat-card');panel.dataset.statsCategory=category;panel.append(element('h3',title),element('small',data.distinct+' entradas · hasta 50 por frecuencia'));
  if(!data.rows.length){panel.append(element('p','Sin registros'));panels.append(panel);return;}
  const wrap=shellNode('div',null,null,'table-scroll'),table=element('table'),head=element('thead'),row=element('tr'),body=element('tbody');
  for(const name of columns)row.append(element('th',name));head.append(row);table.append(head,body);
  for(const r of data.rows){const tr=element('tr');for(const v of values(r))tr.append(element('td',String(v)));body.append(tr);}
  wrap.append(table);panel.append(wrap);panels.append(panel);
}
function renderLegacyAnalytics(data){
 const root=$('trial-legacy-breakdown');root.replaceChildren();if(!data)return;
 root.append(element('h3','Legacy · rendimiento histórico'),element('p',data.valid+'/'+data.matched+' registros estructurados · '+data.fullBring+' Bring completos · '+data.fullLead+' leads propios completos · '+data.fullPreview+' previews completos. Solo campos guardados en el backup; sin reconstrucción ni atribución a builds actuales.'));
 root.append(element('p','Tipos de partida: '+['ranked','calibration','unknown'].map(k=>k+' '+(data.matchKinds[k]??0)).join(' · ')));
 const recent=shellNode('div',null,null,'trial-recent-chart');recent.setAttribute('role','img');recent.setAttribute('aria-label','Resultados recientes en orden de almacenamiento: '+data.recentStorageOrder.map(v=>trialLabels[v]??v).join(', '));
 for(const value of data.recentStorageOrder){const bar=shellNode('span',null,({win:'W',loss:'L',unknown:'?'})[value]??'?','trial-recent-bar');bar.dataset.outcome=value;bar.title=trialLabels[value]??value;recent.append(bar);}
 const recentPanel=shellNode('div',null,null,'trial-stat-recent');recentPanel.dataset.statsCategory='overview';recentPanel.append(element('h3','Últimos '+data.recentStorageOrder.length+' registros · orden de almacenamiento (no cronología verificada)'),recent);root.append(recentPanel);
 const panels=shellNode('div',null,null,'trial-analytics-grid');root.append(panels);
 const table=(title,data,cols,values,category)=>trialAnalyticsTable(panels,title,data,cols,values,category);
 const wl=r=>r.win+'–'+r.loss;
 table('Equipos · clave histórica',data.teams,['Equipo','Registros','W–L','WR'],r=>[r.label?r.label+' ('+r.name+')':r.name,r.count,wl(r),trialWinRate(r.win,r.loss)],'teams');
 table('Pokémon propios · Bring registrado',data.own,['Pokémon','Bring','Lead','Back','MVP','W–L'],r=>[r.name,r.count,r.lead,r.back,r.mvp,wl(r)],'pokemon');
 table('Leads propios · p1/p2',data.leads,['Lead','Registros','W–L','WR'],r=>[r.name.join(' + '),r.count,wl(r),trialWinRate(r.win,r.loss)],'leads');
 table('Rivales · observaciones guardadas',data.rivals,['Rival','Registros','rivalLead','W–L'],r=>[r.name,r.count,r.revealed,wl(r)],'matchups');
 table('Ranks registrados',data.rank,['Rank','Registros','W–L','WR'],r=>[r.name,r.count,wl(r),trialWinRate(r.win,r.loss)],'overview');
 table('Arquetipos · etiquetas originales',data.archetypes,['Etiqueta','Registros','W–L','WR'],r=>[r.name,r.count,wl(r),trialWinRate(r.win,r.loss)],'matchups');
}
function trialDraftDirty(){
 return !!trialShell&&JSON.stringify(nativeDraft())!==trialShell.cleanDraft;
}
function syncTrialDraftControls(){
 if(!trialShell)return;
 for(const n of document.querySelectorAll('#trial-team-library button,#trial-roster button,#trial-continue,#trial-nav button,#trial-steps button'))n.disabled=nativeDraftBusy;
 syncTrialSteps();
}
function syncTrialDraftState(){
 if(!trialShell||!$('trial-draft-state'))return;
 const dirty=trialDraftDirty();
 $('trial-draft-state').textContent=dirty?'Draft con cambios sin guardar.':'Sin cambios pendientes respecto del draft cargado.';
 $('trial-draft-state').classList.toggle('trial-dirty',dirty);
}
function confirmTrialDraftReplacement(){
 return !trialDraftDirty()||window.confirm('Se perderán los cambios no guardados del draft actual. ¿Continuar?');
}
function resetTrialDraftBaseline(clean){
 if(!trialShell)return;
 trialShell.cleanDraft=clean?JSON.stringify(nativeDraft()):null;
 trialShell.cleanSource=null;setTrialSource(null,null);
}
function setTrialSource(kind,id,savedDraft=null){
 if(!trialShell)return;
 if(kind){
  trialShell.cleanDraft=JSON.stringify(savedDraft??nativeDraft());
  trialShell.cleanSource={kind,id};
 }
 trialShell.source=trialDraftDirty()?null:trialShell.cleanSource;
 refreshTrialLibrary();syncTrialDraftState();
}
function filterTrialLibrary(){
 const search=$('trial-team-search'),root=$('trial-team-library');if(!search||!root)return;
 const q=search.value.trim().toLocaleLowerCase();let visible=0;
 for(const b of root.querySelectorAll('button[data-source]')){b.hidden=!!q&&!b.dataset.name.toLocaleLowerCase().includes(q);visible+=Number(!b.hidden);}
 const note=$('trial-team-search-status');if(note)note.textContent=q?visible+' equipos coinciden · Add team sigue disponible.':'';
}
function refreshTrialLibrary(){
 if(!trialShell)return;
 const root=$('trial-team-library');root.replaceChildren();
 const source=trialShell.source;
 const card=(kind,id,name,caption)=>{
  const b=shellButton(null,'',()=>{
   if(nativeDecisionBusy||nativeSaving||nativeDraftBusy)return;
   if(kind==='legacy'){$('native-legacy-team').value=id;$('native-clone').click();}
   else{$('native-saved-choice').value=id;$('native-load-saved').click();}
  },'secondary trial-team-card');
  b.dataset.source=kind;b.dataset.key=id;b.dataset.name=name;
  b.setAttribute('aria-pressed',String(source?.kind===kind&&source.id===id));
  const title=shellNode('div',null,null,'trial-team-card-head');
  title.append(element('strong',name));
  if(source?.kind===kind&&source.id===id)title.append(shellNode('span',null,'Selected','trial-selected-label'));
  b.append(title);
  if(Array.isArray(caption)){
   const metrics=shellNode('div',null,null,'trial-team-metrics');
   for(const [label,value] of caption){const cell=element('span');cell.append(element('strong',String(value)),element('small',label));metrics.append(cell);}
   b.append(metrics);
  }else b.append(element('small',caption));
  root.append(b);
 };
 const legacy=new Map(trialShell.teamOverview.map(t=>[t.key,t]));
 for(const o of $('native-legacy-team').options){
  if(!o.value)continue;
  const r=legacy.get(o.value);
  const caption=r?[['Win rate',r.winRate===null?'—':Math.round(r.winRate*100)+'%'],['Matches',r.matches],['Últ. guardadas',r.recentStorageOrder.filter(x=>x==='Victoria').length+'–'+r.recentStorageOrder.filter(x=>x==='Derrota').length]]:'Backup · estadísticas pendientes';
  card('legacy',o.value,o.textContent,caption);
 }
 for(const o of $('native-saved-choice').options)if(o.value)card('saved',o.value,o.textContent,'Revisión local · historial no atribuido a esta build');
 const add=shellButton('trial-add-team','+ Add team',()=>{
  if(nativeDecisionBusy||nativeSaving||nativeDraftBusy)return;
  if(!confirmTrialDraftReplacement())return;
  nativeDraw({name:'Nuevo equipo',members:Array.from({length:6},nativeEmpty)});resetTrialDraftBaseline(true);
 },'secondary trial-team-card');root.append(add);
 root.append(shellNode('p','trial-team-search-status',null,'muted'));filterTrialLibrary();
 syncTrialDraftControls();
}
function refreshTrialRivalCards(){
 if(!trialShell)return;
 for(let i=0;i<6;i++){
  const input=$('native-rival-'+i),label=input.closest('label');
  label.querySelector('.trial-rival-type')?.remove();
  const search=$('trial-rival-search-'+i),results=$('trial-rival-results-'+i);if(search){search.value='';results.hidden=true;}
  const info=nativeKnowledge.getOptions(input.value),row=shellNode('span',null,null,'trial-rival-type');
  if(info){
   row.append(trialSprite(input.value,'trial-rival-art'));
   for(const t of info.species.types){const badge=shellNode('span',null,t,'trial-type');badge.dataset.type=t.toLowerCase();row.append(badge);}
   row.append(element('small','Base Spe '+info.species.baseStats.Spe));
  }else row.textContent='Identidad no seleccionada';
  label.append(row);
 }
 renderTrialRivalRead();
}
// Catalog possibilities are explicitly NOT opponent predictions. The
// supplied draft is user evidence, not a revealed in-battle fact.
const trialControlMoves={tailwind:'Speed control',trickroom:'Speed control',icywind:'Speed control',electroweb:'Speed control',fakeout:'Disruption',taunt:'Disruption',encore:'Disruption',spore:'Disruption',followme:'Redirection',ragepowder:'Redirection',reflect:'Screens',lightscreen:'Screens',auroraveil:'Screens',sunnyday:'Weather',raindance:'Weather',sandstorm:'Weather',snowscape:'Weather',grassyterrain:'Terrain',psychicterrain:'Terrain',electricterrain:'Terrain',mistyterrain:'Terrain',protect:'Protect',wideguard:'Protect',quickguard:'Protect'};
const trialEntryAbilities={drought:'Weather',drizzle:'Weather',sandstream:'Weather',snowwarning:'Weather',grassysurge:'Terrain',psychicsurge:'Terrain',electricsurge:'Terrain',mistysurge:'Terrain',intimidate:'Disruption'};
function renderTrialRivalRead(){
 const root=$('trial-rival-threats');if(!root)return;root.replaceChildren();
 const rows=Array.from({length:6},(_,i)=>nativeKnowledge.getOptions($('native-rival-'+i).value));
 const selected=rows.filter(Boolean),unique=new Set(selected.map(r=>r.species.num)).size;
 const exact=!!nativeRivalDraft&&nativeRivalDraft.members.every((m,i)=>m.name===$('native-rival-'+i).value);
 $('trial-rival-check').textContent=selected.length+'/6 identidades · '+(unique<selected.length?'Especie duplicada: corregí el preview.':selected.length===6?'Preview completo.':'Completá seis especies distintas.');
 $('trial-rival-evidence').textContent=exact?'Fuente: draft rival aportado. No es información revelada en batalla.':'Fuente: posibilidades del catálogo proyectado, no probabilidad ni moves observados. Speed mostrado = stat base.';
 const groups=new Map();
 function add(category,species){if(!category)return;if(!groups.has(category))groups.set(category,new Set());groups.get(category).add(species);}
 for(const [i,r] of rows.entries()){
  if(!r)continue;
  const m=exact?nativeRivalDraft.members[i]:null;
  for(const move of r.moves.filter(x=>!m||m.moves.includes(x.name))){
   add(trialControlMoves[move.id],r.species.name);
   if(move.nativeEffect?.pivot)add('Pivot',r.species.name);
   if(move.category!=='Status'&&['allAdjacent','allAdjacentFoes'].includes(move.target))add('Spread',r.species.name);
   const boosts=move.nativeEffect?.boosts??{};
   if(move.target==='self'&&Object.values(boosts).some(x=>x>0))add('Setup',r.species.name);
  }
  for(const ability of r.abilities.filter(x=>!m||m.ability===x.name))add(trialEntryAbilities[ability.id],r.species.name);
 }
 for(const [category,names] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
  const card=shellNode('article',null,null,'trial-threat-card');card.append(element('strong',category),element('small',[...names].join(' · ')));root.append(card);
 }
 if(!groups.size)root.append(element('p','Sin capacidades clasificadas en el alcance de esta vista.'));
}
function renderTrialRecommendation(p){
 const root=$('trial-bring-cards');if(!root)return;root.replaceChildren();
 $('trial-original-lineup').hidden=!p.top;
 if(!p.top){$('trial-alternatives').replaceChildren();$('trial-live-selection').textContent='';syncTrialBriefingStatus();return;}
 // Always label the original recommended lineup, not an edited live selection.
 for(const slot of [...p.top.lead,...p.top.bring.filter(s=>!p.top.lead.includes(s))]){
  const m=p.roster.find(x=>x.slot===slot),card=shellNode('article',null,null,'trial-mon');
  card.dataset.position=p.top.lead.includes(slot)?'lead':'back';card.dataset.slot=String(slot);
  const artName=(p.top.mega===slot&&m?.mega)||m?.name||'';
  card.append(element('small',card.dataset.position==='lead'?'LEAD':'BACK'),trialSprite(artName,'trial-bring-art'),element('h3',m?.name??String(slot)));
  const types=shellNode('div',null,null,'trial-rival-type');
  const activeName=p.top.mega===slot&&m?.mega?m.mega:m?.name;
  for(const t of nativeKnowledge.getOptions(activeName||'')?.species.types??[]){const badge=shellNode('span',null,t,'trial-type');badge.dataset.type=t.toLowerCase();types.append(badge);}
  card.append(types);
  if(p.top.mega===slot)card.append(shellNode('span',null,'Mega inicial','trial-mega'));
  root.append(card);
 }
 renderTrialAlternatives(p);renderTrialReveal(p);syncTrialBriefingStatus();
}
function renderTrialAlternatives(p){
 const root=$('trial-alternatives');root.replaceChildren();
 root.append(element('h3','Opciones de Bring 4'),element('p','Seleccionar una opción prepara el cuarteto usado en Live; el preview original y su T1 no se reescriben.'));
 const cards=shellNode('div',null,null,'trial-alternative-grid');root.append(cards);
 for(const [i,row] of p.ranking.slice(0,3).entries()){
  const button=shellButton('trial-option-'+i,'',()=>{
   const select=$('native-bring-row');if(select.disabled)return;
   select.value=String(i);select.dispatchEvent(new Event('change',{bubbles:true}));
  },'secondary trial-alternative');
  button.dataset.row=String(i);
  const names=slots=>slots.map(s=>p.roster.find(m=>m.slot===s)?.name??String(s)).join(' + ');
  button.append(element('strong',i===0?'#1 · Principal':'#'+(i+1)+' · Alternativa'),element('span','Lead · '+names(row.lead)),element('small','Back · '+names(row.bring.filter(s=>!row.lead.includes(s)))),element('small','Cobertura '+(100*row.coverage).toFixed(1)+'% · '+(p.candidatePolicy?'score control M23 ':'score ')+number(row.score)));
  const art=shellNode('span',null,null,'trial-option-art');
  for(const slot of [...row.lead,...row.bring.filter(s=>!row.lead.includes(s))]){
   const m=p.roster.find(x=>x.slot===slot);
   art.append(trialSprite((row.mega===slot&&m?.mega)||m?.name||'','trial-option-sprite'));
  }
  button.append(art);cards.append(button);
 }
 syncTrialSelection();
}
function syncTrialSelection(){
 const root=$('trial-live-selection');if(!root||!nativeAnalysis?.top)return;
 const select=$('native-bring-row'),row=nativeAnalysis.ranking[Number(select.value)];
 if(!row)return;
 for(const b of $('trial-alternatives').querySelectorAll('button[data-row]')){
  b.disabled=select.disabled;b.setAttribute('aria-pressed',String(b.dataset.row===select.value));
 }
 const lead=['native-own-lead-1','native-own-lead-2'].map(id=>Number($(id).value)).filter(Boolean);
 const mega=Number($('native-live-mega').value);
 const original=nativeAnalysis.top;
 const equal=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
 const changed=!equal(row.bring,original.bring)||!equal(lead,original.lead)||mega!==(original.mega??0);
 root.replaceChildren();root.dataset.override=String(changed);
 root.append(element('strong',changed?'Selección para Live · modificada':'Selección para Live · original'),element('span',namesFor(row.bring)+' · Lead: '+namesFor(lead)+' · Mega inicial: '+(mega?slotName(mega):'ninguna')));
 if(changed)root.append(element('small','El T1 de preview corresponde a la recomendación original, no a esta selección. Adaptá después del reveal.'));
 syncTrialBriefingStatus();
}

function restoreTrialEditor(commit){
 const s=trialShell,edit=s.edited;if(!edit)return;
 const {panel,index,before}=edit,changed=JSON.stringify(nativeDraft().members[index])!==JSON.stringify(before);
 if(!commit)nativeSlots[index].restore(before);
 $('native-members').insertBefore(panel,$('native-members').children[index]??null);
 s.edited=null;
 if(commit&&changed){invalidateNativeResults();setTrialSource(null,null);}
 refreshTrialCards();
}
function finishTrialEdit(commit){
 const s=trialShell;if(!s?.edited)return;
 if(commit){
  const m=nativeDraft().members[s.edited.index],values=Object.values(m.points);
  if(values.some(n=>!Number.isInteger(n)||n<0||n>32)||values.reduce((a,b)=>a+b,0)>66){
   $('trial-editor-error').textContent='Stat Points: cada stat entre 0 y 32; máximo 66 en total.';return;
  }
 }
 restoreTrialEditor(commit);s.dialog.close(commit?'saved':'cancel');
}
function installTrialSearch(select,index){
 installTrialSelectSearch(select,'trial-rival-search-'+index,'Buscar rival '+(index+1),'trial-rival-card','trial-rival-results-'+index);
}
function installTrialSelectSearch(select,id,description,wrapperClass,resultsId=id+'-results'){
 const label=select.closest('label'),search=shellNode('input',id),results=shellNode('div',resultsId,null,'trial-search-results');
 search.type='search';search.placeholder=description+'…';search.autocomplete='off';search.setAttribute('aria-label',description);search.setAttribute('aria-controls',results.id);
 const wrapper=shellNode('div',null,null,wrapperClass);label.replaceWith(wrapper);wrapper.append(search,results,label);
 results.hidden=true;
 // Search text is not a selected rival. Blur emits change before click;
 // do not let that event invalidate the preview or remove result buttons.
 search.addEventListener('change',e=>e.stopPropagation());
 const matches=()=>{const q=search.value.trim().toLowerCase();return q?Array.from(select.options).filter(o=>o.value&&o.textContent.toLowerCase().includes(q)).slice(0,8):[];};
 const choose=o=>{select.value=o.value;search.value='';results.hidden=true;select.dispatchEvent(new Event('change',{bubbles:true}));};
 const render=()=>{const rows=matches();results.replaceChildren();results.hidden=!search.value.trim();for(const o of rows)results.append(shellButton(null,o.textContent,()=>choose(o)));if(!rows.length)results.append(element('small','Sin coincidencias'));};
 search.oninput=render;
 search.onkeydown=e=>{
  if(e.key==='Escape'&&search.value){e.preventDefault();e.stopPropagation();search.value='';render();}
  if(e.key==='ArrowDown'&&!results.hidden){e.preventDefault();results.querySelector('button')?.focus();}
  if(e.key==='Enter'){e.preventDefault();const rows=matches();if(rows.length===1)choose(rows[0]);}
 };
 results.addEventListener('keydown',e=>{
  const buttons=[...results.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const next=i+(e.key==='ArrowDown'?1:-1);if(next<0)search.focus();else buttons[next]?.focus();}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();search.value='';render();search.focus();}
 });
 select.addEventListener('change',()=>{search.value='';results.hidden=true;});
}

function renderTrialReveal(p){
 const root=$('trial-reveal-cards'),panel=$('trial-reveal-panel');
 root.replaceChildren();panel.hidden=!p?.top;if(!p?.top)return;
 for(const [i,name] of p.rivals.entries()){
  const slot=i+1,button=shellButton('trial-reveal-'+slot,'',()=>chooseTrialReveal(slot),'secondary trial-reveal-card');
  button.append(trialSprite(name,'trial-reveal-art'),element('strong',name));
  const types=shellNode('span',null,null,'trial-rival-type');
  for(const t of nativeKnowledge.getOptions(name)?.species.types??[]){
   const badge=shellNode('span',null,t,'trial-type');badge.dataset.type=t.toLowerCase();types.append(badge);
  }
  button.append(types);root.append(button);
 }
 syncTrialReveal();
}
function chooseTrialReveal(slot){
 const a=$('native-reveal-1'),b=$('native-reveal-2');
 if(a.disabled||b.disabled)return;
 const picked=[Number(a.value),Number(b.value)].filter(Boolean);
 const index=picked.indexOf(slot);
 if(index>=0)picked.splice(index,1);
 else if(picked.length<2)picked.push(slot);
 else{$('trial-reveal-count').textContent='Dos rivales elegidos. Quitá uno para seleccionar otro.';return;}
 a.value=String(picked[0]??'');b.value=String(picked[1]??'');
 a.dispatchEvent(new Event('change',{bubbles:true}));
}
function syncTrialReveal(){
 if(!trialShell||!$('trial-reveal-cards'))return;
 syncTrialSelection();
 const a=$('native-reveal-1'),b=$('native-reveal-2'),picked=[Number(a.value),Number(b.value)].filter(Boolean);
 const count=$('trial-reveal-count');
 if(nativeTrialEnabled&&nativeUnified()&&!nativeRecordedId)count.textContent='Guardá el preview original para habilitar el reveal.';
 else count.textContent=picked.length+'/2 elegidos'+(nativeRevealRecorded?' · selección registrada':' · seleccioná los dos rivales reales');
 syncTrialBriefingStatus();
 for(let i=1;i<=6;i++){
  const button=$('trial-reveal-'+i);if(!button)continue;
  button.disabled=a.disabled||b.disabled;button.setAttribute('aria-pressed',String(picked.includes(i)));
 }
}
