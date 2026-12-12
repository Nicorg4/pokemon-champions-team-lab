// Trusted compatibility kernel only. node:vm is NOT a security sandbox.
// The Python host validates the generated bundle; do not expose this worker to untrusted code.
import vm from 'node:vm';
import {createInterface} from 'node:readline';
import {performance} from 'node:perf_hooks';
const input=createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false});
const messages=input[Symbol.asyncIterator]();
const read=async()=>{const next=await messages.next();if(next.done)throw Error('Missing protocol message');return JSON.parse(next.value);};
const send=(phase,data)=>process.stdout.write(JSON.stringify({phase,data})+'\n');
try{
 const cfg=await read();
 if(cfg.phase!=='init'||Object.hasOwn(cfg,'reveal'))throw Error('Invalid initial message');
 const sandbox=vm.createContext({performance,console:{info(){},warn(...a){console.error(...a)},error(...a){console.error(...a)}}});
 // Compatibility alias only; no DOM, storage or browser APIs supplied.
 sandbox.window=sandbox;
 const tail=`
const __cfg=JSON.parse(__cfgJson);
migrateState(JSON.stringify(__cfg.projectedBackup));rebuildOpponentIntel();normalizeTeamBuilds();
if(__cfg.mechanics)(${cfg.install})(__cfg.mechanics);
const __metadata=(${cfg.setup.replace('(0,eval)', 'eval')})(__cfg.config);
const __effective=(${cfg.effective})();
return {
  input:JSON.stringify({metadata:__metadata,effective:__effective}),
  analyze(){const start=performance.now();let completed=false;
    for(let i=0;i<80;i++){if(window.runtimeGenerator.next().done){completed=true;break}}
    if(!completed)throw Error('Incomplete generator');
    const analyzeSeconds=(performance.now()-start)/1000;
    const preview=(${cfg.preview})();return JSON.stringify({preview,analyzeSeconds});},
  reveal(json){return JSON.stringify((${cfg.revealCode})(JSON.parse(json)));},
  counts(){return JSON.stringify(window.runtimeMechanicsCounts||null);}
};`;
 const kernel=vm.compileFunction(cfg.kernel+tail,['__cfgJson'],{parsingContext:sandbox,filename:'legacy-kernel.js'})(JSON.stringify(cfg));
 send('input',JSON.parse(kernel.input));
 const begin=await read();if(begin.phase!=='analyze')throw Error('Expected Analyze acknowledgement');
 const preview=JSON.parse(kernel.analyze());send('preview',preview);
 // No reveal or stop message reaches the engine until the preview has completed.
 const request=await read();
 if(request.phase!=='reveal'&&request.phase!=='finish')throw Error('Invalid post-preview message');
 const live=request.phase==='reveal'?JSON.parse(kernel.reveal(JSON.stringify(request.names))):null;
 send('complete',{live,generatedMechanics:JSON.parse(kernel.counts())});
}catch(e){console.error(e.stack);process.exitCode=1;}finally{input.close();}
