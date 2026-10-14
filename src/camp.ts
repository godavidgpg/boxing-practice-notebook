import type {Action, Event, SessionRecord} from './types.ts';
export type Protocol = 'standard'|'choice'|'precision';
export const PROTOCOL_NAMES:Record<Protocol,string>={standard:'기본 라운드',choice:'선택 반응',precision:'정밀 타격'};
export const CHOICE_ACTIONS:Action[]=['jab','cross','body-jab','body-cross'];
export const PRECISION_ACTIONS:Action[]=['jab','body-jab','cross','body-cross'];
export function chooseCue(previous:Action|undefined,random:()=>number=Math.random):Action {
  const options=CHOICE_ACTIONS.filter(a=>a!==previous);
  return options[Math.min(options.length-1,Math.max(0,Math.floor(random()*options.length)))];
}
export function medianOf(values:number[]):number|null {
  const a=values.filter(Number.isFinite).sort((x,y)=>x-y),n=a.length;
  return n?Math.round(n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2):null;
}
const good=(e:Event)=>e.outcome==='success'||e.outcome==='hit';
export function analyzeRound(r:SessionRecord){
  const punches=r.events.filter(e=>e.actor==='user'&&e.outcome!=='unknown'&&['jab','cross','body-jab','body-cross','lead-hook','rear-hook'].includes(e.action));
  // A cue has one result, even when multiple incorrect attempts preceded success.
  const response=r.events.filter(e=>e.actor==='user'&&good(e)&&e.expectedAction===e.action&&e.reaction!==undefined);
  const recovery=punches.filter(e=>e.guardRecoveryMs!==undefined);
  const quality=r.duration>0?Math.min(1,r.observedMs/r.duration):0;
  const half=(late:boolean)=>{
    const events=punches.filter(e=>(e.t>=r.duration/2)===late),guard=events.filter(e=>e.guardKept!==undefined);
    return {n:events.length,guardN:guard.length,guard:guard.length>=3?Math.round(guard.filter(e=>e.guardKept).length/guard.length*100):null};
  };
  const byAction=CHOICE_ACTIONS.map(action=>{
    const a=response.filter(e=>e.action===action);
    return {action,n:a.length,ms:a.length>=3?medianOf(a.map(e=>e.reaction!)):null};
  });
  const first=half(false),last=half(true);
  return {quality,punches: punches.length,recovery:recovery.length>=3?medianOf(recovery.map(e=>e.guardRecoveryMs!)):null,
    recoveryN:recovery.length,responseN:response.length,response:response.length>=3?medianOf(response.map(e=>e.reaction!)):null,
    cadence:medianOf(r.events.flatMap(e=>e.frameIntervalMs!==undefined?[e.frameIntervalMs]:[])),byAction,first,last,
    guardChange:quality>=.8&&first.guard!==null&&last.guard!==null?last.guard-first.guard:null,
    advice:quality<.8?'카메라 위치부터 조정하세요. 관측이 충분해지면 속도와 복귀를 비교합니다.':
      punches.filter(e=>e.guardKept===false).length>=3?'다음 라운드는 반대 손 가드 유지에 집중하세요. 속도보다 손의 복귀 위치를 먼저 확인합니다.':
      recovery.length>=3&&medianOf(recovery.map(e=>e.guardRecoveryMs!))!>700?'다음 라운드는 한 번 치고 가드로 돌아오세요. 복귀 중 손이 계속 보이게 해 주세요.':
      '같은 카메라 위치와 훈련으로 반복하세요. 동작별 표본이 쌓이면 내 기준선과 비교할 수 있습니다.'};
}
export function comparable(a:SessionRecord,b:SessionRecord){
  const ah=a.calibration.strikeLevels,bh=b.calibration.strikeLevels;
  return a.id!==b.id&&a.source==='camera'&&b.source==='camera'&&a.completed&&b.completed&&a.rulesVersion===b.rulesVersion&&
    a.mode===b.mode&&a.stance===b.stance&&a.difficulty===b.difficulty&&(a.protocol??'standard')===(b.protocol??'standard')&&
    (a.calibration.trackingRegion??'full')===(b.calibration.trackingRegion??'full')&&Math.abs(a.calibration.aspect-b.calibration.aspect)<.05&&
    Math.abs(a.duration-b.duration)<1500&&!!ah===!!bh&&(!ah||!bh||Math.abs(ah.headY-bh.headY)<.15&&Math.abs(ah.bodyY-bh.bodyY)<.15)&&
    a.duration>0&&b.duration>0&&a.observedMs/a.duration>=.8&&b.observedMs/b.duration>=.8&&b.startedAt<a.startedAt;
}
export function personalBaseline(r:SessionRecord,history:SessionRecord[]){
  const rounds=history.filter(h=>comparable(r,h)).sort((a,b)=>b.startedAt.localeCompare(a.startedAt)).slice(0,5);
  const current=analyzeRound(r);
  const actions=current.byAction.map(a=>{
    const previous=rounds.map(h=>analyzeRound(h).byAction.find(b=>b.action===a.action)!).filter(b=>b.ms!==null);
    const base=previous.length>=3?medianOf(previous.map(b=>b.ms!)):null;
    return {...a,base,rounds:previous.length,delta:a.ms!==null&&base!==null?a.ms-base:null};
  });
  return {rounds:rounds.length,actions};
}
export function roundLoad(r:SessionRecord):number|null {
  const n=r.effort?.rpe;
  return n!==undefined&&Number.isFinite(n)&&n>=0&&n<=10&&r.duration>0?Math.round(n*r.duration/60000*10)/10:null;
}
export function weekLoad(records:SessionRecord[],now=Date.now()){
  const cutoff=now-7*86400000,rows=records.filter(r=>r.source==='camera'&&Date.parse(r.startedAt)>=cutoff&&Date.parse(r.startedAt)<=now);
  const reported=rows.filter(r=>roundLoad(r)!==null);
  return {total:Math.round(reported.reduce((s,r)=>s+roundLoad(r)!,0)*10)/10,reported:reported.length,rounds:rows.length};
}
