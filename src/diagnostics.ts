import './style.css';
import {drawCamera} from './drawing.ts';
import {upgradeDatabase} from './database-schema.ts';
const storageButton=document.createElement('button');storageButton.textContent='기록 보존 마이그레이션 검사';document.querySelector('main')!.append(storageButton);
storageButton.onclick=async()=>{
  storageButton.disabled=true;const name=`dorm-box-test-${crypto.randomUUID()}`;
  const open=(version:number,upgrade:(d:IDBDatabase)=>void)=>new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open(name,version);r.onupgradeneeded=()=>upgrade(r.result);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  const transact=(d:IDBDatabase,stores:string[],fn:(tx:IDBTransaction)=>void)=>new Promise<void>((resolve,reject)=>{const tx=d.transaction(stores,'readwrite');fn(tx);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});
  let db:IDBDatabase|null=null;
  try{
    db=await open(1,d=>{d.createObjectStore('sessions',{keyPath:'id'});d.createObjectStore('samples',{keyPath:'id'});});
    await transact(db,['sessions','samples'],tx=>{tx.objectStore('sessions').put({id:'legacy-session',sentinel:'preserved'});tx.objectStore('samples').put({id:'legacy-sample',sentinel:'preserved'});});db.close();
    db=await open(2,upgradeDatabase);await transact(db,['workouts'],tx=>tx.objectStore('workouts').put({id:'new-workout',sentinel:'preserved'}));
    for(const [store,id]of [['sessions','legacy-session'],['samples','legacy-sample'],['workouts','new-workout']]){
      const value=await new Promise<{sentinel:string}>((resolve,reject)=>{const r=db!.transaction(store).objectStore(store).get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
      if(value?.sentinel!=='preserved')throw new Error(`${store} not preserved`);
    }
    status.textContent='PASS: v1 boxing session and motion sample preserved; v2 workout written and read. Isolated fixture database only; user records untouched.';
  }catch(error){status.textContent=`FAIL: ${String(error)}`;}
  finally{db?.close();indexedDB.deleteDatabase(name);storageButton.disabled=false;}
};
const button=document.querySelector<HTMLButtonElement>('#run')!,status=document.querySelector<HTMLPreElement>('#status')!;
button.onclick=()=>{
  button.disabled=true;status.textContent='Worker · 로컬 WASM · 자세 모델 로딩 중…';
  const worker=new Worker('/pose-worker.js');
  const timings:number[]=[];let backend='unknown';
  const sendFrame=()=>{const canvas=new OffscreenCanvas(640,480);canvas.getContext('2d')!.fillRect(0,0,640,480);const bitmap=canvas.transferToImageBitmap();worker.postMessage({type:'frame',bitmap,t:performance.now(),aspect:4/3},[bitmap]);};
  const timeout=setTimeout(()=>{status.textContent='FAIL: initialization timeout';worker.terminate();button.disabled=false;},45000);
  worker.onmessage=async(e:MessageEvent)=>{
    if(e.data.type==='ready'){
      backend=e.data.backend;sendFrame();
    }else if(e.data.type==='pose'){
      timings.push(Math.round(e.data.frame.latency));
      if(timings.length<5){status.textContent=`${backend}: warmup/steady blank-frame test ${timings.length}/5`;sendFrame();return;}
      clearTimeout(timeout);
      try{
        const preview=document.createElement('canvas');preview.style.width='320px';preview.style.height='240px';document.querySelector('main')!.append(preview);
        drawCamera(preview,e.data.frame,null,null,true,true,false,null);
        await new Promise<void>(resolve=>requestAnimationFrame(()=>{drawCamera(preview,e.data.frame,null,null,true,true,false,null);resolve();}));
        preview.remove();
        status.textContent=`PASS: local ${backend} Worker; five blank frames inferred; landmarks=${e.data.frame.points.length}; timings=${timings.join(',')}ms; warm steady mean=${Math.round(timings.slice(1).reduce((a,b)=>a+b,0)/4)}ms; empty-landmark rendering and next animation frame passed. No camera accessed; blank frames do not measure real-person accuracy or speed.`;
      }catch(error){status.textContent=`FAIL: empty-landmark rendering: ${error instanceof Error?error.message:String(error)}`;}
      worker.terminate();button.disabled=false;
    }else if(e.data.type==='error'){clearTimeout(timeout);status.textContent=`FAIL: ${e.data.message}`;worker.terminate();button.disabled=false;}
  };
  worker.onerror=()=>{clearTimeout(timeout);status.textContent='FAIL: worker script error';worker.terminate();button.disabled=false;};worker.postMessage({type:'init'});
};
