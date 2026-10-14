import test from 'node:test';
import assert from 'node:assert/strict';
import type {Attack,Motion,Observation,Settings,TrainingSample} from '../src/types.ts';
import {DemoInput} from '../src/demo.ts';
import {calibrate,calibrationQuality,observe,rawFeature} from '../src/pose.ts';
import {attackCollision,resolveAttack,resolveUserStrike,sampleAttack} from '../src/combat.ts';
import {TrainingSession,summarize,summarizeTechnique} from '../src/session.ts';
import {classify,dtw,evaluateSamples,validateSamples} from '../src/templates.ts';
import {MotionDetector} from '../src/motion.ts';
import {CalibrationCapture} from '../src/calibration-capture.ts';
import {canRequestRound,RoundStart} from '../src/round-start.ts';
const settings:Settings={stance:'orthodox',dominant:'right',mirror:true,difficulty:1,duration:30,sound:false,skeleton:true,deviceId:'',guardCoach:true};
const demo=new DemoInput(()=>settings.stance);
const c=calibrate(Array.from({length:25},(_,i)=>demo.frame(i*40)),settings.stance);
const observation=(t:number,guard=false):Observation=>{demo.guard=guard;return observe(demo.frame(t),c);};
const attack=():Attack=>({id:'a',kind:'straight',level:'head',side:'left',release:100,impact:300,end:390,anchor:{x:0,y:0},threatened:true,released:true,samples:[]});
const fill=(a:Attack,fn:(t:number)=>Observation)=>{for(const t of [210,260,310,360,390])sampleAttack(a,fn(t));return resolveAttack(a);};
const punch=(t:number,action:Motion['action']='jab'):Motion=>({id:`m-${t}`,t,action,hand:'left',level:action.startsWith('body')?'body':'head',extent:1.1,confidence:.9,guardKept:true,sequence:[],source:'rules'});
test('stable calibration supports full body; missing feet cannot enable steps',()=>{assert.equal(c.feetVisible,true);const f=demo.frame(0);f.points[27].visibility=0;assert.equal(calibrationQuality(f,true).valid,false);assert.equal(calibrationQuality(f).valid,true);assert.throws(()=>calibrate([f],settings.stance));});

test('start remains requestable after calibration when reaching for the mouse breaks live pose',()=>{
  const missing={...observation(1000),valid:false};
  assert.equal(canRequestRound(true,c,'mitt',settings.stance,false),true);
  const gate=new RoundStart(1000,'start','mitt');
  assert.equal(gate.ready(6000,missing),false);
  assert.equal(gate.ready(5900,observation(5900)),false);
  assert.equal(gate.ready(6500,observation(6100)),false);
  assert.equal(gate.ready(6500,observation(6450)),true);
  assert.equal(canRequestRound(false,c,'mitt',settings.stance,false),false);
  assert.equal(canRequestRound(true,null,'mitt',settings.stance,false),false);
  assert.equal(canRequestRound(true,c,'mitt','southpaw',false),false);
  assert.equal(canRequestRound(true,c,'mitt',settings.stance,true),false);
});
test('step startup still requires full calibration and fresh visible feet after countdown',()=>{
  assert.equal(canRequestRound(true,{...c,feetVisible:false},'steps',settings.stance,false),false);
  const gate=new RoundStart(0,'start','steps');
  assert.equal(gate.ready(5000,{...observation(5000),feetValid:false}),false);
  assert.equal(gate.ready(5500,{...observation(5500),feetValid:true}),true);
});
test('resume countdown leaves elapsed time and combat events frozen until the user returns',()=>{
  const s=new TrainingSession('mitt',settings,c,'camera',0);
  s.ingest(observation(100,true),[]);s.tick(100);s.pause();
  const elapsed=s.elapsed,count=s.record.events.length,gate=new RoundStart(1000,'resume','mitt');
  for(let t=1000;t<=6000;t+=100){s.ingest({...observation(t),valid:false},[]);s.tick(t);assert.equal(gate.ready(t,s.latest),false);}
  assert.equal(s.elapsed,elapsed);assert.equal(s.record.events.length,count);
  s.ingest(observation(6100,true),[]);assert.equal(gate.ready(6100,s.latest),true);assert.equal(s.resume(6100),true);s.tick(6150);assert.equal(s.elapsed,elapsed+50);
});

const cropped=(t:number)=>{const f=new DemoInput(()=>settings.stance).frame(t);for(let i=23;i<33;i++)f.points[i]={x:NaN,y:1.5,z:NaN,visibility:0};return f;};
test('upper-body calibration and features work without any reliable hip or foot coordinates',()=>{
  const frames=Array.from({length:10},(_,i)=>cropped(i*300)),upper=calibrate(frames,settings.stance,'upper');
  assert.equal(upper.feetVisible,false);assert.equal(upper.trackingRegion,'upper');
  const o=observe(cropped(3000),upper);assert.equal(o.valid,true);assert.equal(o.feetValid,false);assert.ok(Number.isFinite(o.body.x)&&Number.isFinite(o.body.y));
  assert.ok(rawFeature(cropped(3000),settings.stance,'upper').every(Number.isFinite));
  assert.equal(calibrationQuality(cropped(0),true,'full').valid,false);
  assert.throws(()=>calibrate(frames,settings.stance,'full',true),/골반|양발/);
});
test('optional hips improve torso proportions but losing hips never interrupts upper-body tracking',()=>{
  const visibleFrames=Array.from({length:10},(_,i)=>new DemoInput(()=>settings.stance).frame(i*300));
  const upper=calibrate(visibleFrames,settings.stance,'upper');
  const before=observe(visibleFrames[0],upper),after=observe(cropped(3000),upper);
  assert.equal(after.valid,true);assert.ok(Math.hypot(after.body.x-before.body.x,after.body.y-before.body.y)<1e-9);assert.equal(before.bodyTracked,true);assert.equal(after.bodyTracked,false);
  const close=cropped(0);close.points[11].x=.29;close.points[12].x=.71;
  assert.equal(calibrationQuality(close,false,'upper').valid,true);
  close.points[15].visibility=0;assert.equal(calibrationQuality(close,false,'upper').valid,false);assert.match(calibrationQuality(close,false,'upper').reason,/양손/);
});
test('five-second preparation excludes button-reaching movement and delayed preparation frames',()=>{
  const capture=new CalibrationCapture(1000,settings.stance,'upper');
  for(let t=1000;t<6000;t+=100){const f=cropped(t);f.points[0].x=t%200?.1:.9;capture.ingest(f);capture.update(t);}
  assert.equal(capture.done,false);assert.match(capture.status(5900).cue,/자세 잡을 시간/);
  capture.ingest(cropped(5999));
  for(let t=6100;t<=8800;t+=300){capture.ingest(cropped(t));capture.update(t);}
  assert.equal(capture.done,false);capture.update(9000);assert.equal(capture.done,true);assert.ok(capture.result);assert.equal(capture.error,'');
});
test('slow capture extends briefly, then succeeds with eight stable frames instead of demanding twenty',()=>{
  const capture=new CalibrationCapture(0,settings.stance,'upper');
  for(let t=5100;t<=7600;t+=500)capture.ingest(cropped(t));
  capture.update(8000);assert.equal(capture.done,false);
  capture.ingest(cropped(8100));capture.update(8100);assert.equal(capture.done,false);
  capture.ingest(cropped(8600));capture.update(8600);assert.ok(capture.result);assert.equal(capture.done,true);
});
test('calibration times out with the missing joint reason and never silently restarts',()=>{
  const capture=new CalibrationCapture(0,settings.stance,'upper');
  for(let t=5000;t<=13000;t+=200){const f=cropped(t);f.points[14].visibility=0;capture.ingest(f);capture.update(t);}
  assert.equal(capture.done,true);assert.equal(capture.result,null);assert.match(capture.error,/팔꿈치/);
  const reason=capture.error;capture.ingest(cropped(14000));capture.update(14000);assert.equal(capture.error,reason);assert.equal(capture.result,null);
});
test('upper-body mitt session continues and guard-coach still judges cropped frames',()=>{
  const upper=calibrate(Array.from({length:10},(_,i)=>cropped(i*100)),settings.stance,'upper');
  const s=new TrainingSession('mitt',settings,upper,'camera',0);
  for(let t=0;t<=5000;t+=50){s.ingest(observe(cropped(t),upper),[]);s.tick(t);}
  assert.equal(s.paused,false);assert.equal(s.record.events.find(e=>e.action==='코치 가드 점검')?.outcome,'hit');
});
test('uncovered head receives one hit',()=>{assert.equal(fill(attack(),t=>observation(t)).outcome,'hit');});
test('projected guard intercepts the attack',()=>{assert.equal(fill(attack(),t=>observation(t,true)).outcome,'blocked');});
test('early slip succeeds, late slip cannot undo contact',()=>{const moved=(t:number)=>({...observation(t),head:{x:.85,y:0}});assert.equal(fill(attack(),moved).outcome,'evaded');assert.equal(fill(attack(),t=>t>=310?moved(t):observation(t)).outcome,'hit');});
test('missing landmarks and time gaps produce unknown, not free dodge points',()=>{assert.equal(fill(attack(),t=>({...observation(t),valid:t!==260})).outcome,'unknown');const a=attack();sampleAttack(a,observation(210));sampleAttack(a,observation(390));assert.equal(resolveAttack(a).outcome,'unknown');});
test('hook spans the head lane: side slip is insufficient, duck clears it',()=>{const a={...attack(),kind:'hook' as const};assert.equal(attackCollision(a,{...observation(300),head:{x:.85,y:0}}),true);assert.equal(fill(a,t=>({...observation(t),head:{x:0,y:.9}})).outcome,'evaded');});
test('head guard does not block body strike',()=>{const o=observation(300,true),a={...attack(),level:'body' as const,anchor:o.body};assert.equal(fill(a,t=>observation(t,true)).outcome,'hit');});
test('opponent guard, dodge and hit are mutually exclusive; wrong target misses',()=>{demo.act('jab',100);const o=observe(demo.frame(100),c),m=punch(100);assert.equal(resolveUserStrike(m,o,'open',{x:0,y:0}).outcome,'hit');assert.equal(resolveUserStrike(m,o,'guard-head',{x:0,y:0}).outcome,'blocked');assert.equal(resolveUserStrike(m,o,'evade',{x:0,y:0}).outcome,'evaded');assert.equal(resolveUserStrike(m,o,'guard-body',{x:0,y:0}).outcome,'hit');assert.equal(resolveUserStrike(m,o,'open',{x:0,y:5}).outcome,'miss');demo.reset();});
test('guard drop coach triggers after sustained lowering, has cooldown and counts a hit',()=>{
  const s=new TrainingSession('mitt',settings,c,'demo',0);
  for(let t=0;t<=15000;t+=50){s.ingest(observation(t),[]);s.tick(t);}
  const checks=s.record.events.filter(e=>e.action==='코치 가드 점검');assert.ok(checks.length>=1&&checks.length<=2);assert.equal(checks[0].outcome,'hit');assert.ok(checks[0].t>2000);assert.equal(summarize({...s.record,duration:s.elapsed}).taken,checks.filter(e=>e.outcome==='hit').length);
});
test('raising guard before coach impact blocks; short drops and disabled coach do not fire',()=>{
  const s=new TrainingSession('mitt',settings,c,'demo',0);
  for(let t=0;t<=4000;t+=50){s.ingest(observation(t,t>1600),[]);s.tick(t);}
  assert.equal(s.record.events.find(e=>e.action==='코치 가드 점검')?.outcome,'blocked');
  const off=new TrainingSession('mitt',{...settings,guardCoach:false},c,'demo',0);for(let t=0;t<=4000;t+=50){off.ingest(observation(t),[]);off.tick(t);}assert.equal(off.attack,null);assert.equal(off.record.events.some(e=>e.action==='코치 가드 점검'),false);
  const short=new TrainingSession('mitt',settings,c,'demo',0);for(let t=0;t<=3000;t+=50){short.ingest(observation(t,t<500||t>1200),[]);short.tick(t);}assert.equal(short.record.events.some(e=>e.action==='코치 가드 점검'),false);
});
test('punch grace prevents coaching during a normal extension',()=>{
  const s=new TrainingSession('mitt',settings,c,'demo',0);
  for(let t=0;t<=3000;t+=50){s.ingest(observation(t,t<700||t>1900),t===900?[punch(t)]:[]);s.tick(t);}
  assert.equal(s.record.events.some(e=>e.action==='코치 가드 점검'),false);
});
test('duplicate punch IDs cannot add duplicate attempts',()=>{const s=new TrainingSession('mitt',{...settings,guardCoach:false},c,'demo',0);s.ingest(observation(0,true),[]);s.tick(50);const m=punch(100);s.ingest(observation(100,true),[m,m]);assert.equal(s.record.events.filter(e=>e.id===m.id).length,1);});
test('tracking loss pauses, pending attack is unknown and no hidden time is scored',()=>{const s=new TrainingSession('duel',settings,c,'demo',0);for(let t=0;t<2600;t+=50){s.ingest(observation(t),[]);s.tick(t);}s.tick(3200);assert.equal(s.paused,true);assert.equal(s.record.events.at(-1)?.outcome,'unknown');const elapsed=s.elapsed;s.tick(7000);assert.equal(s.elapsed,elapsed);s.ingest(observation(7050,true),[]);assert.equal(s.resume(7050),true);s.tick(7100);assert.equal(s.elapsed,elapsed+50);});
test('session totals reconcile all incoming and outgoing outcomes',()=>{const s=new TrainingSession('duel',settings,c,'demo',0);for(let t=0;t<=10000;t+=50){s.ingest(observation(t,t%4000<2000),[]);s.tick(t);}s.finish();const r=summarize(s.record);assert.equal(r.opponentAttempts,r.taken+r.guard+r.evade+r.opponentMiss+r.opponentUnknown);assert.equal(r.userAttempts,r.userHits+r.userBlocked+r.userEvaded+r.userMiss+r.userUnknown);});
test('guard recovery requires stable continuous observations, never across tracking loss',()=>{const s=new TrainingSession('duel',settings,c,'demo',0);s.ingest(observation(100),[punch(100)]);s.ingest(observation(200),[]);s.ingest(observation(350,true),[]);assert.equal(s.record.events[0].guardRecoveryMs,undefined);s.ingest(observation(450,true),[]);assert.equal(s.record.events[0].guardRecoveryMs,250);assert.equal(summarizeTechnique(s.record).guardRecovery,250);s.ingest(observation(550),[punch(550)]);s.ingest({...observation(600),valid:false},[]);s.ingest(observation(700,true),[]);s.ingest(observation(800,true),[]);assert.equal(s.record.events[1].guardRecoveryMs,undefined);});
test('low observation coverage withholds aggregate score',()=>{const s=new TrainingSession('mitt',settings,c,'demo',0);s.record.events=[{id:'1',t:100,actor:'user',action:'jab',outcome:'success',reason:'ok'}];s.record.duration=10000;s.record.observedMs=1000;assert.equal(summarize(s.record).score,null);});
test('opponent hits lower the score; own hit and defense successes raise it',()=>{const s=new TrainingSession('duel',settings,c,'demo',0);s.record.duration=1000;s.record.observedMs=1000;s.record.events=[{id:'1',t:100,actor:'user',action:'jab',outcome:'hit',reason:'ok'},{id:'2',t:200,actor:'opponent',action:'straight',outcome:'hit',reason:'hit'},{id:'3',t:300,actor:'opponent',action:'straight',outcome:'blocked',reason:'guard'},{id:'4',t:400,actor:'user',action:'cross',outcome:'blocked',reason:'blocked'}];assert.equal(summarize(s.record).score,50);});
test('rule motion detector is idle at rest and maps the same left punch by stance',()=>{
  const make=(stance:'orthodox'|'southpaw')=>{const cc={...c,stance},d=new MotionDetector(cc);const events:Motion[]=[];for(let t=0;t<=750;t+=50){const o=observation(t,true);if(t>=200&&t<=400){o.wrists[0]={...o.wrists[0],x:o.wrists[0].x+(t-150)/200,y:o.shoulders[0].y-.1,z:-.5};o.elbows[0]={...o.elbows[0],x:(o.shoulders[0].x+o.wrists[0].x)/2,y:o.shoulders[0].y-.05};}events.push(...d.update(o,rawFeature(demo.frame(t),stance)));}return events;};
  const idle=new MotionDetector(c);for(let t=0;t<1000;t+=50)assert.deepEqual(idle.update(observation(t,true),rawFeature(demo.frame(t),settings.stance)),[]);
  const a=make('orthodox'),b=make('southpaw');assert.equal(a.filter(e=>e.hand==='left').length,1);assert.equal(a.find(e=>e.hand==='left')?.action,'jab');assert.equal(b.find(e=>e.hand==='left')?.action,'cross');
});
test('DTW classifies distinct trajectories and refuses invalid sample inputs',()=>{
  const sequence=(offset:number)=>Array.from({length:15},(_,i)=>Array.from({length:27},()=>offset+i/30));
  const sample=(id:string,label:'jab'|'cross',group:string,offset:number):TrainingSample=>({id,label,sourceGroup:group,stance:'orthodox',sequence:sequence(offset),createdAt:'2026-10-04'});
  const data=[sample('a','jab','one',0),sample('b','cross','one',2),sample('c','jab','two',.02),sample('d','cross','two',2.02)];
  assert.equal(dtw(sequence(0),sequence(0)),0);assert.equal(classify(sequence(0),data)?.label,'jab');assert.equal(evaluateSamples(data).accuracy,1);assert.throws(()=>evaluateSamples(data.slice(0,2)));assert.throws(()=>validateSamples([{...data[0],sequence:[[NaN]]}]));assert.equal(validateSamples(data).length,4);
});
