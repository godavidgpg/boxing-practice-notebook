import type {PoseFrame} from './types.ts';
import {elbowAngle} from './geometry.ts';
import {pixelPoint,visible} from './pose.ts';

export type Exercise='pushup'|'squat'|'lunge'|'plank';
export const EXERCISES:Record<Exercise,{name:string;tag:string;guide:string;cue:string;timed:boolean}>={
  pushup:{name:'팔굽혀펴기',tag:'UPPER BODY',guide:'휴대폰을 옆에 낮게 세워 주세요. 어깨부터 발목까지, 바닥에 닿는 손도 화면에 들어오게 해 주세요.',cue:'팔을 편 자세 → 내려가기 → 다시 펴기',timed:false},
  squat:{name:'스쿼트',tag:'LOWER BODY',guide:'카메라를 옆쪽에 놓고 어깨·골반·무릎·발목이 보이게 서 주세요. 발은 바닥에 둔 채 움직여요.',cue:'바로 서기 → 앉기 → 다시 서기',timed:false},
  lunge:{name:'제자리 런지',tag:'BALANCE',guide:'앞뒤로 발을 벌리고 옆모습이 보이게 서 주세요. 한쪽씩 연습하고 다음 세트에서 앞발을 바꿔 주세요.',cue:'다리 펴기 → 앞무릎 굽히기 → 돌아오기',timed:false},
  plank:{name:'플랭크',tag:'CORE',guide:'카메라를 옆에 낮게 세우고 어깨·팔꿈치·손·골반·발목을 보여 주세요. 팔꿈치를 바닥에 대고 몸을 길게 유지해요.',cue:'어깨·골반·발목을 나란히 유지하기',timed:true},
};
export interface WorkoutMeasurement{valid:boolean;form:boolean;angle:number;side:number;reason:string;}
export function measureWorkout(f:PoseFrame,exercise:Exercise,preferredSide?:number):WorkoutMeasurement{
  const floor=exercise==='pushup'||exercise==='plank';
  const indices=floor?[11,13,15,23,27]:[11,23,25,27];
  const sides=[0,1].filter(side=>indices.every(i=>visible(f.points[i+side],.6)));
  const side=preferredSide!==undefined&&sides.includes(preferredSide)?preferredSide:sides.sort((a,b)=>indices.reduce((n,i)=>n+f.points[i+b].visibility-f.points[i+a].visibility,0))[0];
  const bad=(reason:string):WorkoutMeasurement=>({valid:false,form:false,angle:0,side:side??0,reason});
  if(side===undefined)return bad(floor?'옆모습의 어깨·팔꿈치·손·골반·발목이 모두 보이게 해 주세요.':'옆모습의 어깨·골반·무릎·발목이 모두 보이게 해 주세요.');
  const p=(i:number)=>pixelPoint(f.points[i+side],f.aspect),s=p(11),h=p(23),a=p(27);
  if(Math.hypot(s.x-a.x,s.y-a.y)<.2)return bad('카메라에 몸이 너무 작게 보여요. 조금 더 가까이 놓아 주세요.');
  if(floor&&Math.abs(s.x-a.x)<Math.abs(s.y-a.y)*.8)return bad('바닥 자세를 옆에서 찍어 주세요. 카메라를 낮추면 관절이 잘 보여요.');
  if(!floor&&s.y>=h.y)return bad('어깨부터 발목까지 보이게 카메라를 세워 주세요.');
  const angle=floor?elbowAngle(s,p(13),p(15)):elbowAngle(h,p(25),a);
  const aligned=elbowAngle(s,h,a)>=150;
  const form=!floor||aligned&&(exercise!=='plank'||angle>=55&&angle<=125);
  return {valid:true,form,angle,side,reason:!form?(aligned?'팔꿈치를 어깨 아래에 두고 전완을 바닥에 대 주세요.':'골반이 처지거나 들리지 않게 몸을 나란히 유지해 주세요.'):EXERCISES[exercise].cue};
}
export interface WorkoutRecord{schemaVersion:1;rulesVersion:string;id:string;exercise:Exercise;source:'camera'|'demo';startedAt:string;elapsedMs:number;observedMs:number;heldMs:number;reps:number;rejected:number;completed:boolean;events:{t:number;kind:'rep'|'incomplete';reason:string}[];}
export class WorkoutSession{
  state:'preparing'|'waiting'|'active'|'paused'|'finished'='preparing';
  readyAt:number;remaining:number;record:WorkoutRecord;measurement:WorkoutMeasurement|null=null;
  private lastTick:number;private lastFrame=0;private lastValid=0;private stableAt:number|null=null;private frameGap=0;
  private phase:'seek'|'up'|'down'='seek';private candidate='';private candidateAt=0;private startedRep=0;private side:number|undefined;
  constructor(public exercise:Exercise,public duration:number,source:'camera'|'demo',now:number){
    this.readyAt=now+5000;this.lastTick=now;this.remaining=duration;
    this.record={schemaVersion:1,rulesVersion:'room-workout-1.0',id:crypto.randomUUID(),exercise,source,startedAt:new Date().toISOString(),elapsedMs:0,observedMs:0,heldMs:0,reps:0,rejected:0,completed:false,events:[]};
  }
  private resetCycle(){this.phase='seek';this.candidate='';this.side=undefined;this.stableAt=null;}
  tick(now:number){
    const dt=Math.max(0,now-this.lastTick);this.lastTick=now;
    if(this.state==='preparing'&&now>=this.readyAt)this.state='waiting';
    if(this.state!=='active')return;
    if(now-this.lastValid>700){this.state='waiting';this.resetCycle();return;}
    this.record.elapsedMs=Math.min(this.duration*1000,this.record.elapsedMs+Math.min(dt,250));
    this.remaining=Math.max(0,Math.ceil(this.duration-this.record.elapsedMs/1000));
    if(this.remaining===0)this.finish(true);
  }
  ingest(f:PoseFrame){
    if(this.state==='finished'||this.state==='paused'||f.t<this.readyAt)return;
    this.measurement=measureWorkout(f,this.exercise,this.side);
    const m=this.measurement,dt=this.lastFrame?f.t-this.lastFrame:0;
    this.frameGap=dt;
    this.lastFrame=f.t;
    if(!m.valid){this.resetCycle();return;}
    this.lastValid=f.t;
    if(this.state==='preparing')this.state='waiting';
    if(this.state==='waiting'){
      this.stableAt??=f.t;
      if(dt>250){this.stableAt=f.t;return;}
      if(f.t-this.stableAt>=500){this.state='active';this.lastTick=f.t;this.resetCycle();}
      return;
    }
    if(dt<=0||dt>250){this.resetCycle();return;}
    this.record.observedMs+=dt;
    if(this.side!==undefined&&this.side!==m.side){this.resetCycle();return;}
    if(!m.form){
      if(this.phase==='down'){this.record.rejected++;this.record.events.push({t:this.record.elapsedMs,kind:'incomplete',reason:m.reason});}
      this.resetCycle();return;
    }
    if(this.exercise==='plank'){this.stableAt??=f.t;if(f.t-this.stableAt>=500)this.record.heldMs+=dt;return;}
    const target=m.angle>155?'up':m.angle<(this.exercise==='pushup'?100:110)?'down':'middle';
    if(target!==this.candidate){this.candidate=target;this.candidateAt=f.t;}
    if(f.t-this.candidateAt<120)return;
    if(this.phase==='seek'&&target==='up'){this.phase='up';this.side=m.side;}
    else if(this.phase==='up'&&target==='down'){this.phase='down';this.startedRep=f.t;}
    else if(this.phase==='down'&&target==='up'){
      if(f.t-this.startedRep>=350){this.record.reps++;this.record.events.push({t:this.record.elapsedMs,kind:'rep',reason:'편 자세 → 충분히 굽힌 자세 → 편 자세를 연속 관측했어요.'});}
      else {this.record.rejected++;this.record.events.push({t:this.record.elapsedMs,kind:'incomplete',reason:'동작 전환이 너무 빨라 반복을 확인하지 못했어요.'});}
      this.phase='up';this.side=m.side;
    }
  }
  get cue(){return this.state==='preparing'?'자세 잡을 시간':this.state==='waiting'?(this.frameGap>250&&this.measurement?.valid?'인식이 느려요. 다른 카메라 앱을 닫아 주세요.':'관절이 보이면 자동으로 시작해요'):this.state==='paused'?'잠시 쉬어가요':this.measurement?.reason??EXERCISES[this.exercise].cue;}
  pause(){if(this.state==='finished')return;this.state='paused';this.resetCycle();this.lastFrame=0;}
  resume(now:number){if(this.state!=='paused')return;this.state='preparing';this.readyAt=now+5000;this.lastTick=now;this.lastFrame=0;}
  finish(completed=false){this.state='finished';this.record.completed=completed;this.record.observedMs=Math.min(this.record.observedMs,this.record.elapsedMs);this.record.heldMs=Math.min(this.record.heldMs,this.record.observedMs);}
}

// Synthetic preview passes through the same measurement/counter, never stored as camera data.
export function workoutDemoFrame(exercise:Exercise,t:number):PoseFrame{
  const q=(1-Math.cos(t/3000*Math.PI*2))/2;
  const points=Array.from({length:33},()=>({x:.5,y:.2,z:0,visibility:0}));
  const set=(i:number,x:number,y:number)=>{points[i]={x,y,z:0,visibility:.98};};
  for(const side of [0,1]){
    if(exercise==='pushup'||exercise==='plank'){
      const p=exercise==='pushup'?q:0,s={x:.2,y:.3+p*.2},w={x:.2,y:.68};
      set(11+side,s.x,s.y);set(13+side,exercise==='plank'?.2:(s.x+w.x)/2+p*.16,exercise==='plank'?.62:(s.y+w.y)/2);set(15+side,exercise==='plank'?.38:w.x,exercise==='plank'?.62:w.y);
      set(23+side,.5,s.y+(.56-s.y)*.5);set(25+side,.65,s.y+(.56-s.y)*.75);set(27+side,.8,.56);
    }else{
      set(11+side,.42,.18+q*.16);set(13+side,.35,.35+q*.16);set(15+side,.28,.31+q*.16);
      if(exercise==='lunge'){
        set(23+side,.42,.4+q*.14);set(25+side,side===0?.36-q*.16:.64-q*.19,side===0?.655:.655+q*.185);set(27+side,side===0?.3:.86,.91);
      }else{set(23+side,.45,.4+q*.14);set(25+side,.45+q*.15,.68);set(27+side,.45,.91);}
    }
  }
  set(0,points[11].x-.04,points[11].y-.08);
  return {t,points,aspect:4/3,latency:0};
}
