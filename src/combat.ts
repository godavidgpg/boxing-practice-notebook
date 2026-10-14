import type { Attack, Event, Motion, Observation, Vec } from './types.ts';
import { ellipseIntersects, segmentDistance } from './geometry.ts';
export function attackCollision(a:Attack,o:Observation):boolean {
  const center=a.level==='head'?o.head:o.body,r=a.level==='head'?o.headRadius:o.bodyRadius;
  if(a.kind==='hook')return Math.abs(center.y-a.anchor.y)<r.y+.14&&Math.abs(center.x-a.anchor.x)<1.15+r.x;
  return ellipseIntersects(center,r,a.anchor,{x:.16,y:.18});
}
export function attackGuard(a:Attack,o:Observation):boolean {
  if(!attackCollision(a,o))return false;
  // A documented projected game guard, not an assertion of real physical contact.
  // Wrist must cover the incoming side and forearm must cross that height.
  const i=a.side==='left'?0:1,w=o.wrists[i],e=o.elbows[i];
  if(w.visibility<.65||e.visibility<.65)return false;
  if(a.level==='head')return o.guarded[i]&&Math.abs(w.y-a.anchor.y)<.5&&Math.abs(w.x-a.anchor.x)<.85;
  return segmentDistance(a.anchor,w,e)<.4&&Math.abs(w.x-a.anchor.x)<.75&&w.y>o.head.y+.5;
}
export function sampleAttack(a:Attack,o:Observation) {
  if(o.t<a.impact-90||o.t>a.end)return;
  if(a.samples.at(-1)?.t===o.t)return;
  const valid=o.valid&&(a.level!=='body'||o.bodyTracked!==false);
  a.samples.push({t:o.t,valid,collision:valid&&attackCollision(a,o),guard:valid&&attackGuard(a,o)});
}
export function resolveAttack(a:Attack):Event {
  const samples=a.samples.sort((x,y)=>x.t-y.t);
  const incomplete=!a.released||samples.length<2||samples.some(s=>!s.valid)||samples[0].t>a.impact-90+85||samples.at(-1)!.t<a.end-85||samples.some((s,i)=>i>0&&s.t-samples[i-1].t>140);
  let outcome:Event['outcome']='unknown',reason='공격 구간의 관측이 부족해 판정을 보류했어요.';
  if(!incomplete){
    const contact=samples.find(s=>s.collision);
    if(contact?.guard){outcome='blocked';reason='공격 방향의 손·전완이 가상 타격 영역을 먼저 막았어요.';}
    else if(contact){outcome='hit';reason='타격 구간에 목표 부위가 공격 경로에 남아 있었어요.';}
    else if(a.threatened){outcome='evaded';reason='타격 구간 동안 목표 부위가 공격 경로를 벗어났어요.';}
    else {outcome='miss';reason='상대의 공격 경로가 목표와 겹치지 않았어요.';}
  }
  return {id:a.id,t:a.end,actor:'opponent',action:a.kind==='hook'?'상대 훅':a.level==='body'?'상대 바디샷':'상대 스트레이트',outcome,reason};
}
export type OpponentState='open'|'guard-head'|'guard-body'|'evade';
export function resolveUserStrike(m:Motion,o:Observation|null,state:OpponentState,target:Vec,tolerance=.85):Event {
  let outcome:Event['outcome']='miss',reason='주먹 궤적이 목표 구역에 도달하지 않았어요.';
  if(m.uncertainty){outcome='unknown';reason=m.uncertainty;}
  else if(!o?.valid){outcome='unknown';reason='손이나 몸이 가려져 판정할 수 없어요.';}
  else {
    const wrist=m.strikePoint??o.wrists[m.hand==='right'?1:0];
    // Reach zone is offset to the fighter's shoulder; z is only a supplementary extent signal.
    const onTarget=Math.abs(wrist.y-target.y)<tolerance&&Math.abs(wrist.x-target.x)<1.65&&m.extent>.42;
    if(onTarget){
      if(state==='evade'){outcome='evaded';reason='상대가 타격 순간 목표 구역을 벗어났어요.';}
      else if(state===`guard-${m.level}`){outcome='blocked';reason=`상대가 ${m.level==='head'?'머리':'몸통'} 가드를 유지하고 있어요.`;}
      else {outcome='hit';reason='열린 목표 구역에 공격이 도달했어요.';}
    }
  }
  return {id:m.id,t:m.t,actor:'user',action:m.action,outcome,reason,guardKept:m.guardKept,source:m.source};
}
