import type { Action, Attack, Calibration, Drill, Event, Hand, Mode, Motion, Observation, SessionRecord, Settings } from './types.ts';
import { attackCollision, resolveAttack, resolveUserStrike, sampleAttack } from './combat.ts';
import type { OpponentState } from './combat.ts';
import {strikeLevels} from './strike-calibration.ts';
import {chooseCue,PRECISION_ACTIONS} from './camp.ts';
import type {Protocol} from './camp.ts';
export const RULES_VERSION='projected-boxing-1.2';
const BASIC:Action[]=['jab','cross','lead-hook','rear-hook','body-jab','body-cross','slip-left','slip-right','duck'];
const STEPS:Action[]=['step-left','step-right','step-forward','step-back'];
export class TrainingSession {
  record:SessionRecord;
  elapsed=0;paused=false;pauseReason='';finished=false;
  drill:Drill|null=null;attack:Attack|null=null;opponentState:OpponentState='open';
  latest:Observation|null=null;private lastClock:number;private clockStart:number;
  private nextDrill=0;private nextAttack=1400;private serial=0;private sequence=0;
  private lastObserved=0;private lastGood=0;private stateUntil=0;
  private lowGuardSince:number|null=null;private lastPunch=-1000;private coachCooldown=0;
  private guardCoach:boolean;
  private pendingReturns=new Map<string,{hand:Hand;t:number;stableSince?:number}>();
  private previousValid=false;private previousGuard=false;private previousFrame:number|null=null;
  private issuedIds=new Set<string>();private drillHadUnknown=false;
  constructor(mode:Mode,settings:Settings,calibration:Calibration,source:'camera'|'demo',t:number,private protocol:Protocol='standard',private random:()=>number=Math.random){
    this.lastClock=t;this.clockStart=t;this.lastGood=t;
    this.guardCoach=settings.guardCoach;
    this.record={schemaVersion:1,rulesVersion:RULES_VERSION,id:crypto.randomUUID(),mode,stance:settings.stance,source,difficulty:settings.difficulty,startedAt:new Date().toISOString(),duration:0,observedMs:0,events:[],calibration,completed:false};
    this.record.protocol=protocol;this.record.analysis={version:1,bins:[]};
    this.limit=settings.duration*1000;
  }
  private limit:number;
  get remaining(){return Math.max(0,Math.ceil((this.limit-this.elapsed)/1000));}
  get progress(){return this.elapsed/this.limit;}
  tick(now:number){
    const dt=Math.max(0,now-this.lastClock);this.lastClock=now;
    if(this.finished||this.paused)return;
    if(now-this.lastGood>450){this.pause('자세 인식이 끊겼어요. 화면에 돌아온 뒤 계속해 주세요.');return;}
    this.elapsed+=dt;
    if(this.elapsed>=this.limit){this.finish(true);return;}
    if(this.record.mode==='duel')this.advanceDuel();else {
      if(this.record.mode==='mitt')this.advanceCoach();
      if(!this.attack)this.advanceDrill();
    }
  }
  private add(e:Event){if(this.issuedIds.has(e.id))return;this.issuedIds.add(e.id);this.record.events.push(e);}
  ingest(o:Observation,motions:Motion[]){
    this.latest=o;
    const valid=o.valid&&(this.record.mode!=='steps'||o.feetValid);
    if(valid)this.lastGood=o.t;
    if(this.paused||this.finished)return;
    const rel=o.t-this.clockStart;
    const mapped={...o,t:rel};
    const delta=this.previousFrame===null?0:o.t-this.previousFrame;
    const contiguous=delta>0&&delta<=180&&valid&&this.previousValid;
    if(!contiguous)this.pendingReturns.clear();
    const start=Math.floor(Math.max(0,rel)/5000)*5000;
    let bin=this.record.analysis!.bins.find(b=>b.start===start);
    if(!bin){bin={start,observedMs:0,guardMs:0,frames:0,gapCount:0};this.record.analysis!.bins.push(bin);}
    bin.frames++;if(delta>180)bin.gapCount++;
    if(contiguous){bin.observedMs+=delta;if(this.previousGuard&&o.guarded.every(Boolean))bin.guardMs+=delta;}
    this.previousFrame=o.t;this.previousValid=valid;this.previousGuard=o.guarded.every(Boolean);
    if(this.lastObserved&&valid){const delta=o.t-this.lastObserved;if(delta<=180)this.record.observedMs+=delta;else this.drillHadUnknown=true;}
    this.lastObserved=valid?o.t:0;
    if(!valid)this.drillHadUnknown=true;
    if(this.record.mode==='mitt'&&this.guardCoach){
      if(motions.some(m=>m.hand&&!m.uncertainty)){this.lastPunch=rel;this.lowGuardSince=null;}
      if(valid&&o.guarded.every(Boolean))this.lowGuardSince=null;
      else if(valid&&rel-this.lastPunch>800&&!this.attack&&rel>=this.coachCooldown)this.lowGuardSince??=rel;
      else this.lowGuardSince=null;
    }
    if(this.attack){
      if(!this.attack.released&&rel>=this.attack.release){this.attack.released=true;this.attack.anchor={...(this.attack.level==='head'?o.head:o.body)};this.attack.threatened=valid&&attackCollision(this.attack,o);}
      sampleAttack(this.attack,mapped);
    }
    if(!valid){this.pendingReturns.clear();return;}
    for(const [id,pending]of this.pendingReturns){
      if(rel-pending.t>2500){this.pendingReturns.delete(id);continue;}
      if(o.guarded[pending.hand==='left'?0:1]){
        pending.stableSince??=rel;
        if(rel-pending.stableSince>=90){const event=this.record.events.find(e=>e.id===id);if(event)event.guardRecoveryMs=Math.round(pending.stableSince-pending.t);this.pendingReturns.delete(id);}
      }else pending.stableSince=undefined;
    }
    for(const m of motions){
      const motion={...m,t:m.t-this.clockStart};
      if(this.record.mode==='duel'){
        if(m.hand)this.add(resolveUserStrike(motion,o,this.opponentState,{x:0,y:strikeLevels(this.record.calibration)[m.level==='head'?'headY':'bodyY']}));
      }else if(!this.attack&&this.drill&&!this.drill.resolved&&motion.t>=this.drill.issued&&motion.t<=this.drill.due){
        const correct=this.drill.action===m.action;
        const stable=this.record.mode!=='steps'||(!o.footCrossed&&o.footWidth>.45&&o.footWidth<2.6);
        const target={x:0,y:strikeLevels(this.record.calibration)[m.level==='head'?'headY':'bodyY']};
        const strike=m.hand?resolveUserStrike(motion,o,'open',target,this.protocol==='precision'?.5:.85):null;
        if(strike?.outcome==='unknown'){this.add(strike);this.drillHadUnknown=true;continue;}
        const reached=!strike||strike.outcome==='hit';
        this.add({id:motion.id,t:motion.t,actor:'user',action:m.action,outcome:correct&&stable&&reached?'success':'failed',reason:!correct?'지시한 동작과 다른 동작이 인식됐어요.':!stable?'발 교차 또는 발 간격을 다시 확인해 주세요.':!reached?strike!.reason:'지시한 동작을 시간 안에 수행했어요.',reaction:motion.t-this.drill.issued,guardKept:m.guardKept,source:m.source});
        const logged=this.record.events.find(e=>e.id===motion.id);if(logged)logged.expectedAction=this.drill.action;
        if(correct){this.drill.resolved=true;this.nextDrill=this.elapsed+950;}
        if(this.record.mode==='steps'){
          const event=this.record.events.find(e=>e.id===motion.id);
          if(event)event.stepMetrics={footWidth:o.footWidth,headSway:Math.abs(o.head.x-o.hip.x-(this.record.calibration.head.x-this.record.calibration.hip.x)/this.record.calibration.scale),footCrossed:o.footCrossed};
        }
      }
      const event=this.record.events.find(e=>e.id===motion.id);
      if(event){event.hand=m.hand;event.trace=m.trace;event.frameIntervalMs=contiguous?Math.round(delta):undefined;}
      if(m.hand&&event&&event.outcome!=='unknown'&&!this.pendingReturns.has(motion.id))this.pendingReturns.set(motion.id,{hand:m.hand,t:rel});
    }
  }
  private advanceCoach(){
    if(this.attack&&this.elapsed>this.attack.end){
      const e=resolveAttack(this.attack);e.action='코치 가드 점검';
      e.reason=e.outcome==='hit'?'가드가 내려간 상태로 코치의 가상 펀치를 맞았어요. 준비 자세에서 가드를 올려 주세요.':e.outcome==='blocked'?'코치의 점검 펀치 전에 가드를 올렸어요.':e.outcome==='evaded'?'코치의 점검 펀치를 회피했어요. 준비 자세로 돌아오면 가드를 올려 주세요.':e.reason;
      this.add(e);this.attack=null;this.lowGuardSince=null;this.coachCooldown=this.elapsed+10000;this.nextDrill=this.elapsed+700;
    }
    if(!this.attack&&this.lowGuardSince!==null&&this.elapsed-this.lowGuardSince>=1200&&this.latest?.valid){
      if(this.drill&&!this.drill.resolved){this.add({id:this.drill.id,t:this.elapsed,actor:'drill',action:this.drill.action,outcome:'unknown',reason:'코치 가드 점검으로 현재 지시를 잠시 보류했어요.'});this.drill.resolved=true;}
      const side=this.latest.guarded[0]?'right':'left',release=this.elapsed+650,impact=release+450;
      this.attack={id:`coach-${++this.serial}`,kind:'straight',level:'head',side,release,impact,end:impact+90,anchor:{...this.latest.head},threatened:true,released:false,samples:[]};
      this.lowGuardSince=null;
    }
  }
  private advanceDrill(){
    if(this.drill&&!this.drill.resolved&&this.elapsed>this.drill.due){this.add({id:this.drill.id,t:this.elapsed,actor:'drill',action:this.drill.action,outcome:this.drillHadUnknown?'unknown':'failed',reason:this.drillHadUnknown?'동작 구간에 관측이 끊겼어요.':'제한 시간 안에 요청한 동작이 인식되지 않았어요.'});this.drill.resolved=true;this.nextDrill=this.elapsed+650;}
    if((!this.drill||this.drill.resolved)&&this.elapsed>=this.nextDrill){
      const list=this.record.mode==='steps'?STEPS:this.protocol==='precision'?PRECISION_ACTIONS:BASIC;
      const action=this.record.mode==='mitt'&&this.protocol==='choice'?chooseCue(this.drill?.action,this.random):list[this.sequence%list.length];
      this.sequence++;
      this.drill={id:`drill-${++this.serial}`,action,issued:this.elapsed,due:this.elapsed+(this.record.difficulty===1?3800:this.record.difficulty===2?2900:2200),resolved:false};this.drillHadUnknown=false;
    }
  }
  private advanceDuel(){
    if(this.attack&&this.elapsed>this.attack.end){this.add(resolveAttack(this.attack));this.attack=null;this.nextAttack=this.elapsed+(this.record.difficulty===1?1900:1100);this.opponentState='open';this.stateUntil=this.elapsed+750;}
    if(!this.attack&&this.elapsed>=this.nextAttack&&this.latest){
      const n=this.sequence++,kind=n%3===2?'hook':'straight',level=n%4===3&&this.latest.bodyTracked!==false?'body':'head';
      const release=this.elapsed+(this.record.difficulty===1?1000:700);
      const impact=release+(this.record.difficulty===3?380:570);
      this.attack={id:`attack-${++this.serial}`,kind,level,side:n%2===0?'left':'right',release,impact,end:impact+90,anchor:{...(level==='head'?this.latest.head:this.latest.body)},threatened:true,released:false,samples:[]};
      this.opponentState='open';
    }
    if(!this.attack&&this.elapsed>=this.stateUntil){
      const choices:OpponentState[]=['guard-head','open','guard-body','evade'];
      this.opponentState=choices[this.sequence%choices.length];this.stateUntil=this.elapsed+1000;
    }
  }
  pause(reason='잠시 쉬어가요'){
    if(this.finished||this.paused)return;this.paused=true;this.pauseReason=reason;
    if(this.attack){this.add({...resolveAttack({...this.attack,samples:[]}),action:this.attack.id.startsWith('coach-')?'코치 가드 점검':this.attack.kind==='hook'?'상대 훅':'상대 스트레이트',t:this.elapsed});this.attack=null;this.nextAttack=this.elapsed+1400;}
    if(this.drill&&!this.drill.resolved){this.add({id:this.drill.id,t:this.elapsed,actor:'drill',action:this.drill.action,outcome:'unknown',reason:'일시 정지로 이 동작의 평가를 보류했어요.'});this.drill.resolved=true;this.nextDrill=this.elapsed+500;}
    this.lastObserved=0;
    this.previousFrame=null;this.previousValid=false;
    this.lowGuardSince=null;
    this.pendingReturns.clear();
  }
  resume(now:number):boolean{
    if(!this.latest?.valid||(this.record.mode==='steps'&&!this.latest.feetValid)||now-this.lastGood>300)return false;
    this.paused=false;this.pauseReason='';this.lastClock=now;this.clockStart=now-this.elapsed;this.lastObserved=0;return true;
  }
  finish(completed=false){
    if(this.finished)return;
    if(this.attack){this.add({...resolveAttack({...this.attack,samples:[]}),action:this.attack.id.startsWith('coach-')?'코치 가드 점검':this.attack.kind==='hook'?'상대 훅':'상대 스트레이트',t:this.elapsed});this.attack=null;}
    if(this.drill&&!this.drill.resolved){this.add({id:this.drill.id,t:this.elapsed,actor:'drill',action:this.drill.action,outcome:'unknown',reason:'라운드가 끝나 미완료 지시를 보류했어요.'});}
    this.finished=true;this.record.duration=Math.round(this.elapsed);this.record.observedMs=Math.min(this.record.observedMs,this.record.duration);this.record.completed=completed;
  }
}
export function summarize(record:SessionRecord){
  const user=record.events.filter(e=>e.actor==='user'),opponent=record.events.filter(e=>e.actor==='opponent');
  const count=(events:Event[],outcome:string)=>events.filter(e=>e.outcome===outcome).length;
  const knownUser=user.filter(e=>e.outcome!=='unknown');
  const coverage=record.duration?record.observedMs/record.duration:0;
  const reactions=user.map(e=>e.reaction).filter((n):n is number=>n!==undefined);
  const threats=opponent.filter(e=>e.outcome!=='unknown'&&e.outcome!=='miss');
  const knownAll=record.events.filter(e=>e.outcome!=='unknown');
  const successes=knownAll.filter(e=>e.actor==='user'?['success','hit'].includes(e.outcome):e.actor==='opponent'?['blocked','evaded'].includes(e.outcome):false).length;
  return {userAttempts:user.length,userHits:count(user,'hit'),userBlocked:count(user,'blocked'),userEvaded:count(user,'evaded'),userMiss:count(user,'miss'),userUnknown:count(user,'unknown'),opponentAttempts:opponent.length,taken:count(opponent,'hit'),guard:count(opponent,'blocked'),evade:count(opponent,'evaded'),opponentMiss:count(opponent,'miss'),opponentUnknown:count(opponent,'unknown'),successes:count(user,'success'),failures:count(user,'failed')+count(record.events.filter(e=>e.actor==='drill'),'failed'),unknown:count(record.events,'unknown'),coverage,hitRate:knownUser.length?count(user,'hit')/knownUser.length:0,defenseRate:threats.length?(count(opponent,'blocked')+count(opponent,'evaded'))/threats.length:0,reaction:reactions.length?Math.round(reactions.reduce((s,n)=>s+n,0)/reactions.length):null,guardRate:user.filter(e=>e.guardKept!==undefined).length?user.filter(e=>e.guardKept).length/user.filter(e=>e.guardKept!==undefined).length:0,score:coverage>=.8&&knownAll.length>=3?Math.round(successes/knownAll.length*100):null};
}
export function summarizeTechnique(record:SessionRecord){
  const recoveries=record.events.map(e=>e.guardRecoveryMs).filter((n):n is number=>n!==undefined);
  const steps=record.events.flatMap(e=>e.stepMetrics?[e.stepMetrics]:[]);
  return {guardRecovery:recoveries.length?Math.round(recoveries.reduce((s,n)=>s+n,0)/recoveries.length):null,recoverySamples:recoveries.length,stepSamples:steps.length,footWidth:steps.length?steps.reduce((s,n)=>s+n.footWidth,0)/steps.length:null,headSway:steps.length?steps.reduce((s,n)=>s+n.headSway,0)/steps.length:null,crosses:steps.filter(s=>s.footCrossed).length};
}
