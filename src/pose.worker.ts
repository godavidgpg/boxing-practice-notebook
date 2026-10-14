import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
let detector:PoseLandmarker|null=null;
let backend:'GPU'|'CPU'='GPU';
const scope=self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage=async(message:MessageEvent)=>{
  if(message.data.type==='init'){
    try{
      const vision=await FilesetResolver.forVisionTasks('/wasm');
      const options={runningMode:'VIDEO' as const,numPoses:1,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6,minTrackingConfidence:.6};
      try{detector=await PoseLandmarker.createFromOptions(vision,{...options,baseOptions:{modelAssetPath:'/models/pose_landmarker_full.task',delegate:'GPU'}});}
      catch{backend='CPU';detector=await PoseLandmarker.createFromOptions(vision,{...options,baseOptions:{modelAssetPath:'/models/pose_landmarker_full.task',delegate:'CPU'}});}
      scope.postMessage({type:'ready',backend});
    }catch(error){scope.postMessage({type:'error',message:error instanceof Error?error.message:'자세 모델을 불러올 수 없습니다.'});}
  }else if(message.data.type==='frame'){
    const {bitmap,t,aspect}=message.data as {bitmap:ImageBitmap;t:number;aspect:number};
    try{
      if(!detector)throw new Error('자세 모델이 준비되지 않았습니다.');
      const start=performance.now();const result=detector.detectForVideo(bitmap,t);
      scope.postMessage({type:'pose',generation:message.data.generation,frame:{t,aspect,points:result.landmarks[0]??[],latency:performance.now()-start}});
    }catch(error){scope.postMessage({type:'error',message:error instanceof Error?error.message:'프레임을 처리하지 못했습니다.'});}
    finally{bitmap.close();}
  }
};
