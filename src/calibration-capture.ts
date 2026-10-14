import type {Calibration,PoseFrame,Stance,TrackingRegion} from './types.ts';
import {calibrate,calibrationQuality} from './pose.ts';

export const PREPARATION_MS=5000;
export const CAPTURE_MS=3000;
const MAX_CAPTURE_MS=8000;
export class CalibrationCapture {
  readonly captureAt:number;
  readonly finishAt:number;
  private frames:PoseFrame[]=[];
  private checkedFrame=-1;
  result:Calibration|null=null;
  error='';
  done=false;
  private reason='';
  constructor(start:number,private stance:Stance,readonly region:TrackingRegion,readonly needFeet=false){
    this.captureAt=start+PREPARATION_MS;this.finishAt=this.captureAt+MAX_CAPTURE_MS;
  }
  ingest(frame:PoseFrame){
    // Worker results keep their original capture time; delayed preparation frames are excluded too.
    if(this.done||frame.t<this.captureAt||frame.t>this.finishAt||frame.t<=(this.frames.at(-1)?.t??-Infinity))return;
    this.frames.push(frame);this.frames=this.frames.filter(f=>f.t>=frame.t-3500);
  }
  update(now:number){
    if(this.done||now<this.captureAt+CAPTURE_MS)return;
    const latest=this.frames.at(-1);
    if(latest&&latest.t!==this.checkedFrame&&now-latest.t<=800){
      this.checkedFrame=latest.t;
      try{this.result=calibrate(this.frames,this.stance,this.region,this.needFeet);this.done=true;return;}
      catch(error){this.reason=error instanceof Error?error.message:'자세를 읽지 못했어요.';}
    }
    if(now>=this.finishAt){this.done=true;this.error=!latest||now-latest.t>800?'카메라의 새 영상을 받지 못했어요. 카메라를 다시 연결해 주세요.':this.reason||'얼굴과 양팔이 보이도록 카메라를 조절해 주세요.';}
  }
  status(now:number){
    if(now<this.captureAt)return {label:'GET IN POSITION',cue:`자세 잡을 시간 · ${Math.ceil((this.captureAt-now)/1000)}초`,detail:this.region==='upper'?'버튼에서 손을 떼고 가드를 올리세요. 얼굴·어깨·팔꿈치·양손만 보이면 돼요.':'머리부터 양발까지 화면에 들어오게 서서 가드를 올리세요.'};
    const latest=this.frames.at(-1),quality=latest?calibrationQuality(latest,this.needFeet,this.region):null;
    const count=this.frames.filter(f=>calibrationQuality(f,this.needFeet,this.region).valid).length;
    const remaining=Math.ceil((this.captureAt+CAPTURE_MS-now)/1000);
    return {label:'CALIBRATION',cue:remaining>0?`자세 촬영 중 · ${remaining}초`:'자세를 조금 더 읽고 있어요',detail:quality&&!quality.valid?quality.reason:this.reason||`지금은 잠시 멈춰 주세요. 자세 인식 ${Math.min(count,8)}/8회${this.region==='upper'?' · 하체는 안 보여도 돼요.':''}`};
  }
}
