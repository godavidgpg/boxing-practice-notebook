import {Camera} from './camera.ts';
import {EXERCISES,WorkoutSession,measureWorkout,workoutDemoFrame} from './workout.ts';
import type {Exercise,WorkoutRecord} from './workout.ts';
import type {PoseFrame} from './types.ts';
import {downloadJson,listWorkouts,saveWorkout} from './storage.ts';
import {fitCanvas} from './drawing.ts';
import {visible} from './pose.ts';
import './workout.css';

function illustration(exercise:Exercise){
  const f=workoutDemoFrame(exercise,exercise==='plank'?0:1400),xy=(i:number)=>`${f.points[i].x*160},${f.points[i].y*110}`;
  return `<svg class="exercise-art" viewBox="0 0 160 110" aria-hidden="true"><path d="M12 104H150" stroke="#b5baa8" stroke-width="2"/><circle cx="${f.points[0].x*160}" cy="${f.points[0].y*110}" r="8" fill="#dc6440"/><polyline points="${[15,13,11,23,25,27].map(xy).join(' ')}" fill="none" stroke="#576a4b" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
export function mountWorkouts(host:HTMLElement,beforeCamera:()=>void,notify:(s:string)=>void){
  let exercise:Exercise='pushup',source:'camera'|'demo'='camera',connected=false,connecting=false,active=false;
  let facing:'user'|'environment'='user',session:WorkoutSession|null=null,frame:PoseFrame|null=null,lastDemo=0,lastRender=0,report:WorkoutRecord|null=null,saved=false;
  let records:WorkoutRecord[]=[];
  const el=<T extends HTMLElement>(id:string)=>host.querySelector<T>(`#${id}`)!;
  const setText=(id:string,value:string)=>{const node=el(id);if(node.textContent!==value)node.textContent=value;};
  host.innerHTML=`<div class="page-intro"><div><p class="eyebrow">A LITTLE ROOM. A LITTLE STRONGER.</p><h1>내 방이, <span>운동 공간.</span></h1><p class="intro-text">점프 없이 차분하게. 한 번의 움직임부터 쌓아 보세요.</p></div><span class="workout-stamp">ROOM<br><strong>TO MOVE.</strong></span></div>
  <div class="exercise-grid" role="group" aria-label="맨몸 운동 선택">${Object.entries(EXERCISES).map(([id,e],i)=>`<button class="exercise-card ${i===0?'selected':''}" data-exercise="${id}" aria-pressed="${i===0}"><small>0${i+1} / ${e.tag}</small><strong>${e.name}</strong><span>${e.timed?'유지 시간':'반복 횟수'} 측정</span>${illustration(id as Exercise)}</button>`).join('')}</div>
  <div class="workout-layout"><section class="workout-floor"><div class="session-header"><div><span class="tiny-label">ROOM SESSION</span><h2 id="workout-title">팔굽혀펴기</h2></div><span id="workout-source" class="source-label">카메라 측정</span><strong id="workout-timer" class="workout-timer">01:00</strong></div>
   <div class="workout-camera"><video id="workout-video" muted autoplay playsinline></video><canvas id="workout-canvas" aria-label="맨몸 운동 관절 위치"></canvas><div class="stage-badges"><span>YOUR SPACE</span><span id="workout-tracking">카메라 대기</span></div><div id="workout-empty" class="workout-empty"><div class="empty-workout-art">${illustration('pushup')}</div><strong>옆모습이 보이게 세워 주세요</strong><p>얼굴 인식 없이, 운동에 필요한 관절만 확인해요.</p><button id="workout-camera-quick" class="button primary">카메라 연결</button><button id="workout-demo" class="text-button">움직임 체험하기</button></div></div>
   <div class="cue-panel" role="status" aria-live="polite"><div><span class="tiny-label">ONE GOOD REP AT A TIME</span><strong id="workout-cue">준비되면 시작을 눌러 주세요</strong><p id="workout-detail"></p></div></div>
   <div class="workout-stats"><div><span id="workout-count-label">확인한 반복</span><strong id="workout-count">0<small>회</small></strong></div><div><span>관측한 시간</span><strong id="workout-observed">0<small>초</small></strong></div><div><span>자세 재확인</span><strong id="workout-rejected">0<small>회</small></strong></div></div>
   <div class="workout-actions"><button id="workout-start" class="button primary" disabled>5초 뒤 시작</button><button id="workout-pause" class="button secondary" disabled>일시 정지</button><button id="workout-finish" class="button secondary" disabled>종료</button></div>
  </section><aside class="workout-setup surface"><p class="tiny-label">MAKE SOME SPACE</p><h2>오늘의 세트</h2><p id="workout-guide"></p><label class="field-label" for="workout-duration">세트 시간</label><select id="workout-duration"><option value="30">30초</option><option value="60" selected>1분</option><option value="120">2분</option></select><label class="field-label" for="workout-facing">카메라 방향</label><select id="workout-facing"><option value="user">전면 · 내 화면 보기</option><option value="environment">후면 · 넓게 촬영하기</option></select><button id="workout-connect" class="button secondary full">카메라 연결</button><p class="field-help">시작을 누르면 5초 뒤 관절을 확인해요. 마우스나 화면에서 손을 떼고 자세를 잡으세요.</p><div class="workout-note"><strong>보이는 동작만 기록해요.</strong><p>관절이 가려지면 횟수 확인을 멈춰요. 다시 보이면 자동으로 이어집니다. 영상은 저장·전송하지 않아요.</p></div><details class="mobile-help"><summary>휴대폰에서 사용하기</summary><p>HTTPS 주소를 Safari 또는 Chrome으로 열어 주세요. 카메라를 허용한 뒤 휴대폰을 흔들리지 않게 세워 주세요. 바닥 운동은 가로 촬영이 편해요.</p><p>홈 화면 추가: iPhone은 공유 메뉴, Android는 브라우저의 앱 설치 메뉴를 이용하세요.</p></details></aside></div>
  <section id="workout-report" class="workout-report surface" hidden aria-label="맨몸 운동 세트 평가"></section>
  <section class="workout-history"><div class="section-heading"><div><p class="tiny-label">SMALL WINS ADD UP</p><h2>나의 맨몸 운동 기록</h2></div></div><div id="workout-history"></div></section>`;
  const video=el<HTMLVideoElement>('workout-video');
  const camera=new Camera(video,f=>{frame=f;session?.ingest(f);},message=>{session?.pause();notify(message);});
  const busy=()=>!!session&&session.state!=='finished';
  const speak=(s:string)=>{if(!('speechSynthesis'in window)||document.hidden)return;const u=new SpeechSynthesisUtterance(s);u.lang='ko-KR';speechSynthesis.cancel();speechSynthesis.speak(u);};
  function update(){
    const def=EXERCISES[exercise],record=session?.record;
    el('workout-title').textContent=def.name;el('workout-guide').textContent=def.guide;
    el('workout-empty').hidden=connected||source==='demo';el('workout-source').textContent=source==='demo'?'체험 · 가상 관절':'카메라 측정';
    const m=frame?measureWorkout(frame,exercise):null;
    el('workout-tracking').textContent=source==='demo'?'DEMO INPUT':m?.valid?'관절 관측 중':connected?'카메라 위치 확인':'카메라 대기';
    el('workout-count-label').textContent=def.timed?'확인한 유지 시간':'확인한 반복';
    el('workout-count').innerHTML=`${def.timed?Math.floor((record?.heldMs??0)/1000):record?.reps??0}<small>${def.timed?'초':'회'}</small>`;
    el('workout-observed').innerHTML=`${Math.floor((record?.observedMs??0)/1000)}<small>초</small>`;el('workout-rejected').innerHTML=`${record?.rejected??0}<small>회</small>`;
    const secs=session?.remaining??Number(el<HTMLSelectElement>('workout-duration').value);el('workout-timer').textContent=`${String(Math.floor(secs/60)).padStart(2,'0')}:${String(secs%60).padStart(2,'0')}`;
    setText('workout-cue',session?.state==='preparing'?`${Math.max(0,Math.ceil((session.readyAt-performance.now())/1000))}초 뒤 시작합니다`:busy()?session!.cue:session?.state==='finished'?'한 세트, 해냈어요.':'준비되면 시작을 눌러 주세요');
    setText('workout-detail',source==='demo'?'자동으로 움직이는 가상 관절입니다. 실제 운동 평가와 구분해 저장해요.':session?.state==='waiting'?m?.reason??def.guide:def.cue);
    for(const id of ['workout-duration','workout-facing','workout-connect','workout-camera-quick','workout-demo'])el<HTMLButtonElement>(id).disabled=busy()||connecting;
    el<HTMLButtonElement>('workout-start').disabled=busy()||(!connected&&source!=='demo');
    el<HTMLButtonElement>('workout-pause').disabled=!busy();el('workout-pause').textContent=session?.state==='paused'?'5초 뒤 계속':'일시 정지';el<HTMLButtonElement>('workout-finish').disabled=!busy();
    host.querySelectorAll<HTMLButtonElement>('[data-exercise]').forEach(b=>{b.disabled=busy();b.setAttribute('aria-pressed',String(b.dataset.exercise===exercise));b.classList.toggle('selected',b.dataset.exercise===exercise);});
    video.style.transform=facing==='user'?'scaleX(-1)':'none';
  }
  async function connect(){
    if(busy()||connecting)return;beforeCamera();connecting=true;connected=false;source='camera';frame=null;update();el('workout-connect').textContent='카메라 연결 중…';
    try{await camera.start('',facing);connected=true;notify('연결됐어요. 카메라에 필요한 관절이 보이게 놓고 시작해 주세요.');}
    catch(error){camera.stop();notify(error instanceof Error?error.message:'카메라를 연결하지 못했어요.');}
    finally{connecting=false;el('workout-connect').textContent='카메라 다시 연결';update();}
  }
  function showReport(r:WorkoutRecord){
    const def=EXERCISES[r.exercise],coverage=r.elapsedMs?Math.min(1,r.observedMs/r.elapsedMs):0;
    const section=el('workout-report');section.hidden=false;
    section.innerHTML=`<p class="tiny-label">SESSION COMPLETE · ${r.source==='demo'?'DEMO':'CAMERA'}</p><h2>${def.name} · ${def.timed?`${Math.floor(r.heldMs/1000)}초 유지`:`${r.reps}회 확인`}</h2><p>${Math.round(r.elapsedMs/1000)}초 운동 · 관측 ${Math.round(coverage*100)}% · 자세 재확인 ${r.rejected}회${r.completed?'':' · 중도 종료'}</p><p>${coverage<.7?'관측되지 않은 시간이 많아요. 다음 세트는 카메라 위치를 조절해 주세요.':r.rejected?'몸의 정렬과 동작 전환을 천천히 확인해 보세요.':'다음 세트도 같은 카메라 위치에서 일정한 속도로 움직여 보세요.'}</p><p class="field-help">${r.source==='demo'?'체험 데이터로 실제 운동 능력을 평가하지 않습니다.':'영상의 관절 각도와 연속 관측에 따른 기록입니다. 실제 힘·부하나 임상적 자세 평가가 아닙니다.'}</p><button id="workout-export" class="button secondary">이 기록 내보내기</button>`;
    el('workout-export').onclick=()=>downloadJson(`dorm-box-workout-${r.id}.json`,r);
  }
  async function finish(completed=false){
    if(!session||saved)return;session.finish(completed);saved=true;report=session.record;showReport(report);update();speak('세트 종료');
    try{await saveWorkout(report);records=await listWorkouts();renderHistory();}catch{notify('기록을 저장하지 못했어요. 이 기록 내보내기로 보관해 주세요.');}
  }
  function renderHistory(){
    const container=el('workout-history');container.replaceChildren();
    if(!records.length){container.innerHTML='<p class="empty-inline">아직 맨몸 운동 기록이 없어요. 첫 세트를 시작해 보세요.</p>';return;}
    for(const r of records.slice(0,8)){const b=document.createElement('button');b.className='workout-history-row';b.innerHTML=`<span><strong>${EXERCISES[r.exercise].name}</strong><small>${new Date(r.startedAt).toLocaleDateString('ko-KR')} · ${r.source==='demo'?'체험':'카메라'}</small></span><strong>${EXERCISES[r.exercise].timed?`${Math.floor(r.heldMs/1000)}초`:`${r.reps}회`}</strong><span>평가 보기 →</span>`;b.onclick=()=>{showReport(r);el('workout-report').scrollIntoView({behavior:'smooth',block:'nearest'});};container.append(b);}
  }
  host.querySelectorAll<HTMLButtonElement>('[data-exercise]').forEach(b=>b.onclick=()=>{if(busy())return;exercise=b.dataset.exercise as Exercise;session=null;host.querySelector('.empty-workout-art')!.innerHTML=illustration(exercise);frame=source==='demo'?workoutDemoFrame(exercise,performance.now()):frame;el('workout-report').hidden=true;update();});
  el('workout-camera-quick').onclick=()=>void connect();el('workout-connect').onclick=()=>void connect();
  el('workout-demo').onclick=()=>{camera.stop();connected=false;source='demo';frame=workoutDemoFrame(exercise,performance.now());update();};
  el<HTMLSelectElement>('workout-facing').onchange=()=>{facing=el<HTMLSelectElement>('workout-facing').value as typeof facing;if(connected)void connect();};
  el<HTMLSelectElement>('workout-duration').onchange=update;
  el('workout-start').onclick=()=>{if(busy()||!connected&&source!=='demo')return;session=new WorkoutSession(exercise,Number(el<HTMLSelectElement>('workout-duration').value),source,performance.now());saved=false;el('workout-report').hidden=true;speak('5초 뒤 시작합니다. 자세를 잡아 주세요');update();};
  el('workout-pause').onclick=()=>{if(session?.state==='paused'){session.resume(performance.now());speak('5초 뒤 계속합니다');}else session?.pause();update();};
  el('workout-finish').onclick=()=>void finish();
  function draw(){
    const {ctx,width,height}=fitCanvas(el<HTMLCanvasElement>('workout-canvas'));ctx.clearRect(0,0,width,height);if(!frame)return;
    const iw=Math.min(width,height*frame.aspect),ih=iw/frame.aspect,ox=(width-iw)/2,oy=(height-ih)/2;
    const xy=(i:number)=>({x:ox+(facing==='user'?1-frame!.points[i].x:frame!.points[i].x)*iw,y:oy+frame!.points[i].y*ih});
    ctx.lineWidth=source==='demo'?10:3;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=measureWorkout(frame,exercise).form?'#567447':'#bc4424';
    for(const [a,b]of [[11,13],[13,15],[11,23],[23,25],[25,27],[12,14],[14,16],[12,24],[24,26],[26,28]]){if(!visible(frame.points[a])||!visible(frame.points[b]))continue;const p=xy(a),q=xy(b);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();}
    if(source==='demo'&&visible(frame.points[0])){const p=xy(0);ctx.fillStyle='#dc6440';ctx.beginPath();ctx.arc(p.x,p.y,iw*.025,0,Math.PI*2);ctx.fill();}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden){session?.pause();update();}});
  void listWorkouts().then(r=>{records=r;renderHistory();}).catch(()=>notify('맨몸 운동 기록을 불러오지 못했어요. 다른 탭을 닫고 새로고침해 주세요.'));
  update();renderHistory();
  return {
    setActive(value:boolean){active=value;if(!value)session?.pause();update();},
    stopCamera(){camera.stop();connected=false;frame=null;session?.pause();update();},
    destroy(){camera.destroy();},
    tick(t:number){if(!active)return;if(source==='demo'&&t-lastDemo>=50){lastDemo=t;frame=workoutDemoFrame(exercise,t);session?.ingest(frame);}session?.tick(t);if(session?.state==='finished'&&!saved)void finish(true);draw();if(t-lastRender>120){lastRender=t;update();}},
  };
}
