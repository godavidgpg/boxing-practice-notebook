import type { Calibration, Observation, Point, PoseFrame, Stance, TrackingRegion, Vec } from './types.ts';
import { clamp, distance, median, midpoint } from './geometry.ts';
export function visible(p: Point | undefined, threshold=.55): boolean {
  return !!p && [p.x,p.y,p.z,p.visibility].every(Number.isFinite) && p.visibility>=threshold && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1;
}
export const pixelPoint = (p: Point, aspect: number): Point => ({...p,x:p.x*aspect,z:p.z*aspect});
export function calibrationQuality(f: PoseFrame, needFeet=false,region:TrackingRegion='full'): {valid:boolean;reason:string} {
  const groups:[number[],string][]=[[[0],'얼굴'],[[11,12],'양쪽 어깨'],[[13,14],'양쪽 팔꿈치'],[[15,16],'양손']];
  if(region==='full'||needFeet)groups.push([[23,24],'골반']);
  if(needFeet)groups.push([[27,28,29,30,31,32],'양발']);
  const missing=groups.filter(([indices])=>indices.some(i=>!visible(f.points[i]))).map(([,name])=>name);
  if(missing.length)return {valid:false,reason:`${missing.join('·')}이 잘 보이지 않아요. 화면 안에 들어오게 조절해 주세요.`};
  const width=distance(pixelPoint(f.points[11],f.aspect),pixelPoint(f.points[12],f.aspect));
  if(width<.1 || width>(region==='upper'?.95:.65)) return {valid:false,reason:'카메라와 거리를 조절하고 두 어깨가 보이게 서 주세요.'};
  return {valid:true,reason:'자세를 읽고 있어요'};
}
export function calibrate(frames: PoseFrame[], stance: Stance,region:TrackingRegion='full',needFeet=false): Calibration {
  const valid=frames.filter(f=>calibrationQuality(f,needFeet,region).valid);
  if(valid.length<8){
    const last=frames.at(-1),quality=last?calibrationQuality(last,needFeet,region):null;
    throw new Error(quality&&!quality.valid?quality.reason:`자세를 ${valid.length}/8회 읽었어요. 인식 속도가 느리면 다른 카메라 앱을 닫고 다시 보정해 주세요.`);
  }
  if(valid.at(-1)!.t-valid[0].t<600)throw new Error('1초 정도 같은 자세를 유지해 주세요.');
  if(valid.length<frames.length*.7)throw new Error('촬영 중 관절이 자주 가려졌어요. 얼굴·어깨·팔꿈치·양손이 보이게 유지해 주세요.');
  const point=(i:number):Point=>({x:median(valid.map(f=>f.points[i].x*f.aspect)),y:median(valid.map(f=>f.points[i].y)),z:median(valid.map(f=>f.points[i].z*f.aspect)),visibility:median(valid.map(f=>f.points[i].visibility))});
  const scale=median(valid.map(f=>distance(pixelPoint(f.points[11],f.aspect),pixelPoint(f.points[12],f.aspect))));
  const spread=(values:number[])=>{const sorted=values.sort((a,b)=>a-b);return sorted[Math.ceil((sorted.length-1)*.9)]-sorted[Math.floor((sorted.length-1)*.1)];};
  if(spread(valid.map(f=>f.points[0].x*f.aspect))/scale>.35||spread(valid.map(f=>f.points[0].y))/scale>.35)throw new Error('촬영 중 머리가 크게 움직였어요. 촬영 안내가 나오면 잠시 멈춰 주세요.');
  const head=point(0),shoulder=midpoint(point(11),point(12));
  // Upper-body framing uses a fixed shoulder-based virtual torso, never off-screen hip predictions.
  const hipFrames=valid.filter(f=>[23,24].every(i=>visible(f.points[i])));
  const measuredRatio=hipFrames.length>=valid.length*.8?median(hipFrames.map(f=>((f.points[23].y+f.points[24].y-f.points[11].y-f.points[12].y)/2)/scale)):1.35;
  const torsoShoulderRatio=measuredRatio>=.6&&measuredRatio<=2.5?measuredRatio:1.35;
  const hip=region==='upper'?{x:shoulder.x,y:shoulder.y+scale*torsoShoulderRatio}:midpoint(point(23),point(24));
  const feetVisible=valid.filter(f=>calibrationQuality(f,true).valid).length>=valid.length*.8;
  const feet:[Vec,Vec]=feetVisible?[point(27),point(28)]:[{...hip},{...hip}];
  return {version:1,createdAt:new Date().toISOString(),trackingRegion:region,torsoShoulderRatio,stance,aspect:valid[0].aspect,scale,head,hip,feet,footWidth:distance(...feet),footSign:Math.sign(feet[0].x-feet[1].x)||1,shoulderY:shoulder.y,bodyY:(shoulder.y+hip.y)/2,guard:[point(15),point(16)],feetVisible};
}
export function observe(f: PoseFrame,c: Calibration): Observation {
  const transform=(i:number):Point=>{const p=f.points[i]??{x:0,y:0,z:0,visibility:0};return {...p,x:(p.x*f.aspect-c.hip.x)/c.scale,y:(p.y-c.head.y)/c.scale,z:p.z*f.aspect/c.scale};};
  const region=c.trackingRegion??'full',quality=calibrationQuality(f,false,region),head=transform(0);
  const shoulders:[Point,Point]=[transform(11),transform(12)],elbows:[Point,Point]=[transform(13),transform(14)],wrists:[Point,Point]=[transform(15),transform(16)];
  const shoulder=midpoint(...shoulders),hip=region==='upper'?{x:shoulder.x,y:shoulder.y+(c.torsoShoulderRatio??1.35)}:midpoint(transform(23),transform(24));
  const bodyTracked=[23,24].every(i=>visible(f.points[i],.65));
  const body=midpoint(midpoint(...shoulders),bodyTracked?midpoint(transform(23),transform(24)):hip),ankles:[Vec,Vec]=[transform(27),transform(28)];
  const feetValid=calibrationQuality(f,true).valid;
  const guarded=wrists.map((w,i)=>distance(w,head)<.72 && w.y<head.y+.42 && elbows[i].y>w.y-.15) as [boolean,boolean];
  return {bodyTracked,t:f.t,valid:quality.valid,feetValid,quality:clamp(Math.min(...[0,11,12,13,14,15,16,...(region==='full'?[23,24]:[])].map(i=>f.points[i]?.visibility??0))),reason:quality.reason,head,hip,body,shoulders,elbows,wrists,ankles,guarded,headRadius:{x:.25,y:.34},bodyRadius:{x:.46,y:Math.max(.4,(hip.y-(shoulders[0].y+shoulders[1].y)/2)*.46)},footWidth:distance(...ankles),footCrossed:feetValid && Math.sign(ankles[0].x-ankles[1].x)!==c.footSign && Math.abs(ankles[0].x-ankles[1].x)>.15,latency:f.latency};
}
export function rawFeature(f: PoseFrame,stance: Stance,region:TrackingRegion='full'): number[] {
  const p=[...f.points],aspect=f.aspect,s=distance(pixelPoint(p[11],aspect),pixelPoint(p[12],aspect))||1;
  const center=midpoint(pixelPoint(p[11],aspect),pixelPoint(p[12],aspect));
  if(region==='upper')for(const [index,sign]of [[23,-1],[24,1]])p[index]={x:(center.x+sign*s*.28)/aspect,y:center.y+s*1.35,z:(p[11].z+p[12].z)/2,visibility:0};
  const indices=stance==='orthodox'?[15,13,11,16,14,12,0,23,24]:[16,14,12,15,13,11,0,24,23];
  const flip=stance==='orthodox'?1:-1;
  return indices.flatMap(i=>[(p[i].x*aspect-center.x)/s*flip,(p[i].y-center.y)/s,p[i].z*aspect/s]);
}
