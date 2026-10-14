import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeRound,personalBaseline,comparable,roundLoad,weekLoad,chooseCue} from '../src/camp.ts';
import {TrainingSession} from '../src/session.ts';
import {DemoInput} from '../src/demo.ts';
import {calibrate,observe} from '../src/pose.ts';
import type {SessionRecord,Settings,Motion} from '../src/types.ts';
const demo=new DemoInput(()=>'orthodox');demo.guard=true;
const c=calibrate(Array.from({length:25},(_,i)=>demo.frame(i*40)),'orthodox','upper');
const settings:Settings={stance:'orthodox',dominant:'right',mirror:true,difficulty:1,duration:60,sound:false,skeleton:true,deviceId:'',guardCoach:false};
const o=(t:number)=>observe(demo.frame(t),c);
function record(id='now',date='2026-10-04T12:00:00Z',reaction=500):SessionRecord{
  const r=new TrainingSession('mitt',settings,c,'camera',0,'choice').record;
  return {...r,id,startedAt:date,duration:60000,observedMs:57000,completed:true,events:Array.from({length:6},(_,i)=>({id:`${id}-${i}`,t:i*10000+1000,actor:'user',action:'jab',expectedAction:'jab',outcome:'success',reaction,guardKept:i<3,guardRecoveryMs:200,reason:'test'}))};
}
test('unknown and incorrect reactions never improve the response metric; sparse samples withheld',()=>{
  const r=record();r.events[0].outcome='unknown';r.events[1].expectedAction='cross';r.events[2].outcome='failed';r.events[3].reaction=undefined;
  assert.equal(analyzeRound(r).responseN,2);assert.equal(analyzeRound(r).response,null);
});
test('baseline requires three matched camera rounds and excludes demo, framing, duration, protocol and rule changes',()=>{
  const r=record(),old=[1,2,3].map(i=>record(`old${i}`,`2026-10-0${i}T12:00:00Z`,650));
  assert.equal(personalBaseline(r,old.slice(0,2)).actions[0].delta,null);
  assert.equal(personalBaseline(r,old).actions[0].delta,-150);
  for(const changed of [{source:'demo'},{duration:30000},{protocol:'precision'},{rulesVersion:'old'},{observedMs:5000},{stance:'southpaw'}])assert.equal(comparable(r,{...old[0],...changed} as SessionRecord),false);
  assert.equal(comparable(r,{...old[0],calibration:{...c,trackingRegion:'full'}}),false);
});
test('first/second half guard change is descriptive and withheld for insufficient coverage',()=>{
  const r=record();assert.equal(analyzeRound(r).guardChange,-100);r.observedMs=500;assert.equal(analyzeRound(r).guardChange,null);
});
test('round effort uses active minutes; missing effort and demo excluded from seven-day load',()=>{
  const r=record();assert.equal(roundLoad(r),null);r.effort={rpe:4,recordedAt:r.startedAt};assert.equal(roundLoad(r),4);
  const old={...r,id:'old',startedAt:'2026-09-01T12:00:00Z'},fake={...r,id:'demo',source:'demo' as const};
  assert.deepEqual(weekLoad([r,old,fake,record('no-rpe')],Date.parse('2026-10-04T13:00:00Z')),{total:4,reported:1,rounds:2});
  r.effort.rpe=11;assert.equal(roundLoad(r),null);
});
test('choice protocol varies cues and excludes immediate repeats',()=>{
  assert.equal(chooseCue('jab',()=>0),'cross');assert.equal(chooseCue('jab',()=>.99),'body-cross');
  const s=new TrainingSession('mitt',settings,c,'camera',0,'choice',()=>.99);s.ingest(o(100),[]);s.tick(100);assert.equal(s.drill?.action,'body-cross');
});
test('precision changes target tolerance, with successful protocol metadata and hand attached',()=>{
  const m:Motion={id:'p',t:150,action:'jab',hand:'left',level:'head',extent:1,confidence:1,guardKept:true,source:'rules',sequence:[],strikePoint:{x:0,y:.65}};
  const results=['standard','precision'].map(protocol=>{const s=new TrainingSession('mitt',settings,c,'camera',0,protocol as 'standard'|'precision');s.ingest(o(50),[]);s.tick(50);s.ingest(o(150),[m]);return s.record.events[0];});
  assert.equal(results[0].outcome,'success');assert.equal(results[1].outcome,'failed');assert.equal(results[1].expectedAction,'jab');assert.equal(results[1].hand,'left');
});
test('a valid-looking frame after a long gap cannot earn a guard recovery',()=>{
  const s=new TrainingSession('duel',settings,c,'camera',0);
  const m:Motion={id:'p',t:100,action:'jab',hand:'left',level:'head',extent:1,confidence:1,guardKept:true,source:'rules',sequence:[],strikePoint:{x:0,y:0}};
  s.ingest(o(100),[m]);s.ingest(o(500),[]);s.ingest(o(600),[]);s.ingest(o(700),[]);
  assert.equal(s.record.events[0].guardRecoveryMs,undefined);assert.equal(s.record.analysis!.bins[0].gapCount,1);
});
test('legacy records without camp fields remain readable with empty analysis',()=>{
  const r=record();delete r.protocol;delete r.analysis;r.events=[];assert.equal(analyzeRound(r).response,null);assert.equal(personalBaseline(r,[]).rounds,0);assert.equal(roundLoad(r),null);
});
