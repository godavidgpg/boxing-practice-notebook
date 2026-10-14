import type {Action,PoseFrame,Stance,TrainingSample} from './types.ts';
import {calibrationQuality,rawFeature} from './pose.ts';
export async function extractClip(file:File,label:Action,stance:Stance,sourceGroup:string,onProgress:(percent:number)=>void):Promise<TrainingSample>{
  if(file.size>100_000_000)throw new Error('100MB 이하의 짧은 영상을 선택해 주세요.');
  const video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';
  const url=URL.createObjectURL(file);video.src=url;
  const worker=new Worker('/pose-worker.js');
  const wait=(type:string,send:()=>void)=>new Promise<PoseFrame|undefined>((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('영상 추출 시간이 초과됐습니다.')),45000);
    worker.onmessage=(e:MessageEvent)=>{if(e.data.type===type){clearTimeout(timeout);resolve(e.data.frame);}else if(e.data.type==='error'){clearTimeout(timeout);reject(new Error(e.data.message));}};
    worker.onerror=()=>{clearTimeout(timeout);reject(new Error('자세 추출 Worker가 중단됐습니다.'));};send();
  });
  try{
    await new Promise<void>((resolve,reject)=>{video.onloadeddata=()=>resolve();video.onerror=()=>reject(new Error('이 영상 형식을 읽을 수 없습니다. MP4 또는 WebM을 사용해 주세요.'));});
    if(!Number.isFinite(video.duration)||video.duration<=.2||video.duration>8)throw new Error('0.2~8초 길이의 단일 동작 영상을 사용해 주세요.');
    await wait('ready',()=>worker.postMessage({type:'init'}));
    const sequence:number[][]=[];const count=Math.min(120,Math.floor(video.duration*20));let valid=0;
    for(let i=0;i<count;i++){
      const time=Math.min(video.duration-.02,.01+i/20);
      await new Promise<void>((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('영상 탐색 시간이 초과됐습니다.')),5000);video.onseeked=()=>{clearTimeout(timeout);resolve();};video.currentTime=time;});
      const bitmap=await createImageBitmap(video,{resizeWidth:640,resizeHeight:Math.round(640*video.videoHeight/video.videoWidth)});
      const frame=await wait('pose',()=>worker.postMessage({type:'frame',bitmap,t:1000+i*50,aspect:video.videoWidth/video.videoHeight},[bitmap]));
      if(frame&&calibrationQuality(frame,false,'upper').valid){sequence.push(rawFeature(frame,stance,'upper'));valid++;}
      onProgress(Math.round((i+1)/count*100));
    }
    if(valid/count<.8||sequence.length<5)throw new Error('영상에서 한 사람의 얼굴·어깨·팔꿈치·양손이 충분히 보이지 않습니다. 상체가 보이는 단일 동작 영상을 사용해 주세요.');
    return {id:crypto.randomUUID(),label,stance,trackingRegion:'upper',sourceGroup,sequence:trimSequence(sequence),createdAt:new Date().toISOString()};
  }finally{worker.terminate();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}
}
export function trimSequence(sequence:number[][]):number[][]{
  if(sequence.length<8)return sequence;
  const speeds=sequence.map((row,i)=>i===0?0:Math.sqrt(row.reduce((sum,n,j)=>sum+(n-sequence[i-1][j])**2,0)/row.length));
  const max=Math.max(...speeds),threshold=Math.max(.025,max*.2);
  const moving=speeds.map((n,i)=>n>=threshold?i:-1).filter(i=>i>=0);
  if(!moving.length)return sequence;
  return sequence.slice(Math.max(0,moving[0]-2),Math.min(sequence.length,moving.at(-1)!+3));
}
