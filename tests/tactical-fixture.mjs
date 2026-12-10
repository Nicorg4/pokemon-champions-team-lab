import {nativeFixture} from './native-fixture.mjs';
export function tacticalFixture(){
 const {catalog,draft}=nativeFixture();
 const empty=()=>({boosts:{},self:null,selfBoost:null,secondaries:[],recoil:null,drain:null,heal:null,status:null,volatile:null,pivot:false,forceSwitch:false,selfdestruct:false,breaksProtect:false,willCrit:false,unsupported:false,hooks:[]});
 const move=(id,category='Physical',type='Normal',power=80,priority=0,target='normal')=>({id,name:id,category,type,power,priority,target,accuracy:100,flags:['protect'],nonstandard:null,explicitBan:false,variablePower:false,fixedDamage:false,multihit:false,damagePrefill:{eligible:category!=='Status',reasons:[]},nativeEffect:empty()});
 catalog.moves=[move('hit'),move('wave','Special','Water',90,0,'allAdjacentFoes'),move('protect','Status','Normal',0,4,'self'),move('tailwind','Status','Flying',0,0,'allySide'),move('trickroom','Status','Psychic',0,-7,'all'),move('fakeout','Physical','Normal',40,3),move('taunt','Status','Dark',0,0),move('helpinghand','Status','Normal',0,5,'adjacentAlly'),move('swordsdance','Status','Normal',0,0,'self')];
 catalog.moves.find(m=>m.id==='fakeout').nativeEffect.secondaries=[{boosts:{},status:null,volatile:'flinch',chance:100}];
 for(const s of catalog.species)s.learnset=catalog.moves.map(m=>m.id);
 draft.members.forEach((m,i)=>{m.item='';m.moves=['hit','wave',i%2?'trickroom':'tailwind',i%2?'protect':'fakeout'];});
 return {catalog,draft};
}
