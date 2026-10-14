import type {PoseFrame} from './types.ts';
import type {PoseLandmarker} from '@mediapipe/tasks-vision';
export class Camera {
  private mainDetector:PoseLandmarker|null=null;
  private stream:MediaStream|null=null;private worker:Worker|null=null;private busy=false;private active=false;private timer=0;private lastVideo=-1;private lastSent=0;
  private readiness:Promise<void>|null=null;private stopGeneration=0;
  constructor(public video:HTMLVideoElement,private onFrame:(frame:PoseFrame)=>void,private onError:(message:string)=>void){}
  private async initializeWorker(){
    if(this.readiness)return this.readiness;
    this.worker=new Worker('/pose-worker.js');
    this.readiness=new Promise<void>((resolve,reject)=>{
      const timeout=window.setTimeout(()=>{this.readiness=null;this.worker?.terminate();this.worker=null;reject(new Error('자세 모델 로딩 시간이 초과됐습니다. 다시 연결해 주세요.'));},45000);
      this.worker!.onmessage=(message:MessageEvent)=>{
        if(message.data.type==='ready'){clearTimeout(timeout);resolve();}
        else if(message.data.type==='pose'){if(message.data.generation!==this.stopGeneration)return;this.busy=false;if(this.active)this.onFrame(message.data.frame);}
        else if(message.data.type==='error'){clearTimeout(timeout);this.busy=false;if(this.active)this.onError(message.data.message);reject(new Error(message.data.message));}
      };
      this.worker!.onerror=()=>{clearTimeout(timeout);this.readiness=null;if(this.active)this.onError('자세 모델 실행에 실패했습니다. 카메라를 다시 연결해 주세요.');reject(new Error('Worker failed'));};
      this.worker!.postMessage({type:'init'});
    });
    return this.readiness;
  }
  async initialize(){
    if(this.mainDetector)return;
    if(typeof OffscreenCanvas!=='undefined'&&typeof createImageBitmap==='function'){
      try{await this.initializeWorker();return;}catch{this.worker?.terminate();this.worker=null;this.readiness=null;}
    }
    // Some mobile browsers cannot run the graphics delegate in a worker.
    const {FilesetResolver,PoseLandmarker}=await import('@mediapipe/tasks-vision');
    const files=await FilesetResolver.forVisionTasks('/wasm');
    const options={runningMode:'VIDEO' as const,numPoses:1,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6,minTrackingConfidence:.6};
    try{this.mainDetector=await PoseLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:'/models/pose_landmarker_full.task',delegate:'GPU'}});}
    catch{this.mainDetector=await PoseLandmarker.createFromOptions(files,{...options,baseOptions:{modelAssetPath:'/models/pose_landmarker_full.task',delegate:'CPU'}});}
  }
  async start(deviceId='',facingMode:'user'|'environment'='user'){
    this.stop();const generation=this.stopGeneration;
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('카메라는 localhost 또는 HTTPS에서 사용할 수 있습니다.');
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:960},height:{ideal:720},frameRate:{ideal:30},...(deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:facingMode}})}});
    if(generation!==this.stopGeneration){stream.getTracks().forEach(t=>t.stop());return;}
    this.stream=stream;this.video.srcObject=stream;await this.video.play();
    try{await this.initialize();}catch(e){this.stop();this.worker?.terminate();this.worker=null;this.readiness=null;throw e;}
    if(generation!==this.stopGeneration)return;
    this.active=true;this.lastVideo=-1;this.lastSent=0;this.loop();
  }
  private loop=()=>{
    if(!this.active)return;
    const now=performance.now();
    if(!this.busy&&this.video.readyState>=2&&this.video.currentTime!==this.lastVideo&&now-this.lastSent>45){
      this.busy=true;this.lastVideo=this.video.currentTime;this.lastSent=now;
      const generation=this.stopGeneration;
      if(this.mainDetector){
        try{const started=performance.now(),result=this.mainDetector.detectForVideo(this.video,now);this.onFrame({t:now,aspect:this.video.videoWidth/this.video.videoHeight,points:result.landmarks[0]??[],latency:performance.now()-started});}
        catch{this.onError('자세 인식을 이어가지 못했어요. 카메라를 다시 연결해 주세요.');}
        finally{this.busy=false;}
        this.timer=requestAnimationFrame(this.loop);return;
      }
      createImageBitmap(this.video,{resizeWidth:640,resizeHeight:Math.round(640*this.video.videoHeight/this.video.videoWidth)}).then(bitmap=>{
        if(!this.active||generation!==this.stopGeneration){bitmap.close();this.busy=false;return;}
        this.worker?.postMessage({type:'frame',bitmap,t:now,aspect:this.video.videoWidth/this.video.videoHeight,generation},[bitmap]);
      }).catch(()=>{this.busy=false;this.onError('카메라 프레임을 읽지 못했습니다. 다시 연결해 주세요.');});
    }
    this.timer=requestAnimationFrame(this.loop);
  };
  stop(){this.stopGeneration++;this.active=false;cancelAnimationFrame(this.timer);this.stream?.getTracks().forEach(track=>track.stop());this.stream=null;this.video.srcObject=null;this.busy=false;}
  destroy(){this.stop();this.worker?.terminate();this.worker=null;this.readiness=null;this.mainDetector?.close();this.mainDetector=null;}
}
