import test from 'node:test';
import assert from 'node:assert/strict';
import {DemoInput} from '../src/demo.ts';
import {calibrate,observe} from '../src/pose.ts';
import {MotionDetector} from '../src/motion.ts';
import {resolveUserStrike,sampleAttack,resolveAttack} from '../src/combat.ts';
import {StrikeCalibrationCapture,strikeLevel} from '../src/strike-calibration.ts';
import {TrainingSession,summarize} from '../src/session.ts';
import type {Attack,Motion,Observation,Settings} from '../src/types.ts';
const demo=new DemoInput(()=>'orthodox');
const c={...calibrate(Array.from({length:25},(_,i)=>demo.frame(i*40)),'orthodox','upper'),strikeLevels:{headY:0,bodyY:1.1}};
const point=(x:number,y:number)=>({x,y,z:0,visibility:1});
function o(t:number,y=.1):Observation{return {...observe(demo.frame(t),c),t,shoulders:[point(-.5,.8),point(.5,.8)],elbows:[point(-.65,1),point(.65,1)],wrists:[point(-.35,y),point(.35,.1)],guarded:[true,true]};}
const m:Motion={id:'m',t:300,hand:'left',action:'body-jab',level:'body',extent:1,confidence:.8,guardKept:true,sequence:[],source:'rules'};
test('fixed target heights identify a level-change body jab even beside the lowered shoulder',()=>{
  const detector=new MotionDetector(c);let events:Motion[]=[];
  detector.update(o(0),[]);
  for(const [t,x,y] of [[50,-.75,.5],[100,-1.05,.8],[150,-1.4,1.1],[200,-1.4,1.1],[250,-.8,.5]]){
    const f=o(t);f.wrists[0]=point(x,y);f.elbows[0]=point((x-.5)/2,(y+.8)/2);f.guarded[0]=false;
    events.push(...detector.update(f,[]));
  }
  const punch=events.find(e=>e.hand);assert.ok(punch);assert.equal(punch.action,'body-jab');assert.equal(punch.uncertainty,undefined);assert.ok(punch.strikePoint!.y>.9);
});
test('target boundary abstains instead of forcing a head/body classification',()=>{assert.equal(strikeLevel(.55,c).uncertain,true);assert.equal(strikeLevel(1.1,c).level,'body');assert.equal(strikeLevel(0,c).level,'head');});
test('a saved extension point judges contact even after the wrist returned to guard',()=>{
  const f=o(350);assert.equal(resolveUserStrike({...m,strikePoint:{x:-.8,y:1.1}},f,'open',{x:0,y:1.1}).outcome,'hit');
  assert.equal(resolveUserStrike({...m,uncertainty:'머리·몸통 경계'},f,'open',{x:0,y:0}).outcome,'unknown');
});
test('mitt uncertainty is excluded from failures and does not resolve the requested drill',()=>{
  const settings:Settings={stance:'orthodox',dominant:'right',mirror:true,difficulty:1,duration:30,sound:false,skeleton:true,deviceId:'',guardCoach:false};
  const s=new TrainingSession('mitt',settings,c,'camera',0);s.ingest(o(100),[]);s.tick(100);
  s.ingest(o(200),[{...m,t:200,uncertainty:'머리·몸통 경계'}]);
  assert.equal(s.record.events[0].outcome,'unknown');assert.equal(s.drill!.resolved,false);assert.equal(summarize(s.record).failures,0);
});
test('hidden torso never earns a body dodge or hit from an inferred hip',()=>{
  const a:Attack={id:'a',kind:'straight',level:'body',side:'left',release:100,impact:300,end:390,anchor:{x:0,y:1},threatened:true,released:true,samples:[]};
  for(const t of [210,260,310,360,390])sampleAttack(a,{...o(t),bodyTracked:false});
  assert.equal(resolveAttack(a).outcome,'unknown');
});
test('personal height capture excludes five-second preparation, then captures both levels',()=>{
  const capture=new StrikeCalibrationCapture(0,c);
  for(let t=0;t<5000;t+=100)capture.ingest(o(t,2));
  for(let t=5000;t<=8000;t+=100){capture.ingest(o(t,0));capture.update(t);}
  assert.equal(capture.stage,'body');assert.equal(capture.done,false);
  for(let t=13000;t<=16000;t+=100){capture.ingest(o(t,1.1));capture.update(t);}
  assert.deepEqual(capture.result,{headY:0,bodyY:1.1});
});
test('overlapping target heights and missing frames cannot overwrite calibration',()=>{
  const capture=new StrikeCalibrationCapture(0,c);
  for(let t=5000;t<=8000;t+=100){capture.ingest(o(t,0));capture.update(t);}
  for(let t=13000;t<=21000;t+=100){capture.ingest(o(t,.2));capture.update(t);}
  assert.equal(capture.done,true);assert.equal(capture.result,undefined);assert.match(capture.error,/낮게/);
  const empty=new StrikeCalibrationCapture(0,c);empty.update(13000);assert.equal(empty.done,true);assert.equal(empty.result,undefined);
});
