import type { Action, Calibration, Hand, Motion, Observation, TrainingSample } from './types.ts';
import { clamp, elbowAngle, median } from './geometry.ts';
import { classify } from './templates.ts';
import {strikeLevel} from './strike-calibration.ts';
type Snapshot={t:number;extent:number;x:number;y:number;angle:number;relX:number;guard:boolean};
type Arm = { phase:'rest'|'moving'|'locked'; start:number; origin:number[]; previous:number[]; previousT:number; max:number; lastExtent:number; sequence:number[][]; snapshots:Snapshot[];restAngle:number; lastMotion?:Motion };
const fresh=():Arm=>({phase:'rest',start:0,origin:[],previous:[],previousT:0,max:0,lastExtent:0,sequence:[],snapshots:[],restAngle:0});
export class MotionDetector {
  private arms:[Arm,Arm]=[fresh(),fresh()];
  private movementLocks=new Set<string>();
  private serial=0;
  private headX:number; private headY:number; private footX:number; private footY:number;
  constructor(private calibration:Calibration,private samples:TrainingSample[]=[]) {
    this.samples=samples.filter(s=>(s.trackingRegion??'full')===(calibration.trackingRegion??'full'));
    this.headX=(calibration.head.x-calibration.hip.x)/calibration.scale;this.headY=0;
    this.footX=((calibration.feet[0].x+calibration.feet[1].x)/2-calibration.hip.x)/calibration.scale;
    this.footY=((calibration.feet[0].y+calibration.feet[1].y)/2-calibration.head.y)/calibration.scale;
  }
  reset(){this.arms=[fresh(),fresh()];this.movementLocks.clear();}
  update(o:Observation,features:number[]):Motion[] {
    if(!o.valid){this.reset();return [];}
    const events:Motion[]=[];
    for(const i of [0,1] as const){
      const arm=this.arms[i],w=o.wrists[i],s=o.shoulders[i];
      const rel=[w.x-s.x,w.y-s.y,w.z-s.z];
      if(!arm.previous.length){arm.previous=rel;arm.origin=rel;arm.previousT=o.t;arm.restAngle=elbowAngle(s,o.elbows[i],w);continue;}
      const dt=(o.t-arm.previousT)/1000;
      if(dt<=0)continue;
      if(dt>.18){this.arms[i]=fresh();continue;}
      const speed=Math.hypot(rel[0]-arm.previous[0],rel[1]-arm.previous[1],(rel[2]-arm.previous[2])*.55)/dt;
      const extent=Math.hypot(rel[0]-arm.origin[0],rel[1]-arm.origin[1],(rel[2]-arm.origin[2])*.55);
      const angle=elbowAngle(s,o.elbows[i],w);
      if(arm.phase==='rest'){
        if(speed>1.6&&extent>.16){arm.phase='moving';arm.start=o.t;arm.sequence=[];arm.snapshots=[];arm.max=extent;}
        else if(o.guarded[i] || angle<110){arm.origin=arm.origin.map((n,k)=>n*.9+rel[k]*.1);arm.restAngle=angle;}
      }
      if(arm.phase==='moving'){
        arm.sequence.push(features);arm.max=Math.max(arm.max,extent);
        arm.snapshots.push({t:o.t-arm.start,extent,x:w.x,y:w.y,angle,relX:rel[0],guard:o.guarded[i===0?1:0]});
        const duration=o.t-arm.start;
        const peak=arm.snapshots.filter(p=>p.extent>=arm.max*.8);
        const apex=extent<arm.lastExtent-.025 || (angle>150&&duration>85&&peak.length>=2) || duration>320;
        if(apex&&arm.max>.42&&duration>=60){
          const lead=(this.calibration.stance==='orthodox'?0:1)===i;
          const peakAngle=median(peak.map(p=>p.angle));
          const curved=Math.abs(median(peak.map(p=>p.relX))-arm.origin[0])>.42&&peakAngle<150;
          const strikePoint={x:median(peak.map(p=>p.x)),y:median(peak.map(p=>p.y))};
          const height=strikeLevel(strikePoint.y,this.calibration),body=height.level==='body';
          let uncertainty=peak.length<2?'펀치가 뻗은 구간의 관측이 부족해요.':height.uncertain?'머리와 몸통의 타격 높이가 애매해요. 머리·바디 높이 보정을 해 주세요.':!curved&&peakAngle<135&&peakAngle-arm.restAngle<25?'팔을 내린 동작과 펀치의 구분이 어려워요.':undefined;
          if(curved&&body)uncertainty='바디 훅은 현재 지원하는 동작과 구분하기 어려워요.';
          let action:Action=curved?(lead?'lead-hook':'rear-hook'):body?(lead?'body-jab':'body-cross'):(lead?'jab':'cross');
          let confidence=clamp(.52+arm.max*.25);let source:'rules'|'personal'='rules';
          const allowed:Action[]=lead?['jab','lead-hook','body-jab']:['cross','rear-hook','body-cross'];
          const personal=classify(arm.sequence,this.samples,allowed);
          if(!uncertainty&&personal&&personal.distance<.55&&personal.margin>.025&&personal.label.startsWith('body')===body){action=personal.label;confidence=clamp(1-personal.distance);source='personal';}
          const motion:Motion={id:`motion-${++this.serial}`,t:o.t,action,hand:(i===0?'left':'right') as Hand,level:action.startsWith('body')?'body':'head',extent:arm.max,confidence:uncertainty?0:confidence,guardKept:peak.every(p=>p.guard),sequence:arm.sequence,source,strikePoint,uncertainty};
          motion.trace=arm.snapshots.slice(-32).map(p=>({t:Math.round(p.t),x:p.x,y:p.y}));
          events.push(motion);arm.lastMotion=motion;arm.phase='locked';
        }else if(duration>750){arm.phase='locked';}
      }
      if(arm.phase==='locked'&&extent<.24&&(o.guarded[i]||angle<115)){
        arm.phase='rest';arm.origin=rel;arm.restAngle=angle;arm.max=0;arm.sequence=[];arm.snapshots=[];
      }
      arm.lastExtent=extent;arm.previous=rel;arm.previousT=o.t;
    }
    const dx=o.head.x-this.headX,dy=o.head.y-this.headY;
    const movement=(key:string,active:boolean,reset:boolean,action:Action,amount:number)=>{
      if(reset)this.movementLocks.delete(key);
      if(active&&!this.movementLocks.has(key)){this.movementLocks.add(key);events.push({id:`motion-${++this.serial}`,t:o.t,action,level:'head',extent:amount,confidence:.7,guardKept:o.guarded.some(Boolean),sequence:[features],source:'rules'});}
    };
    movement('slip',Math.abs(dx)>.45,Math.abs(dx)<.2,dx>0?'slip-left':'slip-right',Math.abs(dx));
    movement('duck',dy>.48,dy<.2,'duck',dy);
    if(o.feetValid){
      const fx=(o.ankles[0].x+o.ankles[1].x)/2-this.footX,fy=(o.ankles[0].y+o.ankles[1].y)/2-this.footY;
      movement('step-x',Math.abs(fx)>.42,Math.abs(fx)<.18,fx>0?'step-left':'step-right',Math.abs(fx));
      movement('step-y',Math.abs(fy)>.28,Math.abs(fy)<.12,fy>0?'step-forward':'step-back',Math.abs(fy));
    }
    return events;
  }
}
