import type {Calibration,Observation} from './types.ts';
import {median} from './geometry.ts';

// Heights share the fixed camera/ready-pose coordinate system, not the moving shoulder.
export function strikeLevels(c:Calibration){return c.strikeLevels??{headY:0,bodyY:(c.bodyY-c.head.y)/c.scale};}
export function strikeLevel(y:number,c:Calibration){
  const levels=strikeLevels(c),head=Math.abs(y-levels.headY),body=Math.abs(y-levels.bodyY);
  const margin=Math.max(.12,(levels.bodyY-levels.headY)*.12);
  return {level:body<head?'body' as const:'head' as const,
    uncertain:!Number.isFinite(y)||Math.abs(head-body)<margin||Math.min(head,body)>.7};
}

export class StrikeCalibrationCapture {
  stage:'head'|'body'='head'; captureAt:number; done=false; error='';
  result:Calibration['strikeLevels'];
  private headY=0;private frames:Observation[]=[];
  constructor(now:number,private calibration:Calibration){this.captureAt=now+5000;}
  ingest(o:Observation){
    if(this.done||o.t<this.captureAt)return;
    this.frames.push(o);this.frames=this.frames.filter(f=>o.t-f.t<=2500);
  }
  status(now:number){
    const target=this.stage==='head'?'머리':'몸통';
    return {cue:now<this.captureAt?`${Math.ceil((this.captureAt-now)/1000)}초 뒤 ${target} 높이 촬영`:`앞손을 ${target} 높이로 뻗고 잠시 유지하세요`,
      detail:`${this.stage==='head'?'1':'2'} / 2 · 카메라와 발 위치를 유지하세요. 빠르게 치지 말고, 양손과 팔꿈치가 화면에 보이게 해 주세요.`};
  }
  update(now:number){
    if(this.done||now<this.captureAt+3000)return;
    const i=this.calibration.stance==='orthodox'?0:1;
    const valid=this.frames.filter(f=>f.valid&&f.wrists[i].visibility>=.65);
    let reason='양손과 팔꿈치를 화면 안에 두고 천천히 유지해 주세요.';
    if(valid.length>=8&&valid.at(-1)!.t-valid[0].t>=600&&now-valid.at(-1)!.t<400&&valid.length>=this.frames.length*.8){
      const heights=valid.map(f=>f.wrists[i].y),y=median(heights);
      const spread=median(heights.map(v=>Math.abs(v-y)));
      if(spread>.1||heights.filter(v=>Math.abs(v-y)<.2).length<heights.length*.8)reason='손 높이가 움직였어요. 한 높이에서 잠시 멈춰 주세요.';
      else if(this.stage==='head'&&(y<-.7||y>.65))reason='첫 촬영은 준비 자세의 얼굴 높이로 앞손을 뻗어 주세요.';
      else if(this.stage==='body'&&(y-this.headY<.45||y-this.headY>2.8))reason='몸통 목표는 머리 목표보다 분명히 낮게, 화면 안에서 잡아 주세요.';
      else {
        if(this.stage==='head'){this.headY=y;this.stage='body';this.frames=[];this.captureAt=now+5000;}
        else {this.result={headY:this.headY,bodyY:y};this.done=true;}
        return;
      }
    }
    if(now>=this.captureAt+8000){this.done=true;this.error=reason;}
  }
}
