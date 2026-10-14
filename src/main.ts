import './style.css';
import './studio.css';
import {mountCamp,appendCampReport} from './camp-ui.ts';
import type {CampPreset} from './camp-ui.ts';
import type {Protocol} from './camp.ts';
import {modeArt,cornerArt} from './art.ts';
import {mountWorkouts} from './workout-ui.ts';
import type {Action,Calibration,Mode,Motion,Observation,PoseFrame,SessionRecord,TrainingSample} from './types.ts';
import {ACTION_NAMES,OUTCOME_NAMES} from './types.ts';
import {calibrate,observe,rawFeature} from './pose.ts';
import {CalibrationCapture} from './calibration-capture.ts';
import {StrikeCalibrationCapture} from './strike-calibration.ts';
import {canRequestRound,RoundStart} from './round-start.ts';
import {MotionDetector} from './motion.ts';
import {TrainingSession,summarize,summarizeTechnique} from './session.ts';
import {Camera} from './camera.ts';
import {DemoInput} from './demo.ts';
import {drawArena,drawCamera} from './drawing.ts';
import {deleteSample,deleteSession,downloadJson,importSamples,listSamples,listSessions,loadSettings,saveSample,saveSession,saveSettings} from './storage.ts';
import {evaluateSamples} from './templates.ts';
import {extractClip,trimSequence} from './extract.ts';

const icon=(name:string)=>{
  const paths:Record<string,string>={box:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 3 3 5-6"/>',play:'<path d="m9 5 11 7-11 7Z"/>',camera:'<path d="M14 4h-4L8 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-4Z"/><circle cx="12" cy="13" r="4"/>',target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',steps:'<path d="M5 4v6l4 3v7M19 4v6l-4 3v7M3 20h8M13 20h8"/>',duel:'<path d="m5 3 14 18M19 3 5 21M3 7l5-4M16 21l5-4"/>',chart:'<path d="M3 3v18h18M7 15l4-5 4 3 5-7"/>',data:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4"/>',check:'<path d="m5 12 4 4L19 6"/>',pause:'<path d="M8 5v14M16 5v14"/>',stop:'<rect x="5" y="5" width="14" height="14" rx="2"/>',sound:'<path d="m11 4-5 5H2v6h4l5 5ZM15 8c3 2 3 6 0 8M18 4c6 4 6 12 0 16"/>'};
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]??paths.box}</svg>`;
};
const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));
const $=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const modeNames:Record<Mode,string>={mitt:'기본 동작',steps:'스텝 연습',duel:'결투'};
let settings=loadSettings(),mode:Mode='mitt',source:'camera'|'demo'='camera';
let frame:PoseFrame|null=null,calibration:Calibration|null=null,observation:Observation|null=null,detector:MotionDetector|null=null,session:TrainingSession|null=null;
let samples:TrainingSample[]=[],records:SessionRecord[]=[],cameraConnected=false,connecting=false,lastDemo=0,lastHud=0,lastCue='',lastEventCount=0;
let calibrationCapture:CalibrationCapture|null=null,calibrationError='',calibrationAnnounced=false,captureFrames:number[][]|null=null,captureDeadline=0,captureStart=0,captureLabel:Action='jab';
let captureGroup:string=crypto.randomUUID(),report:SessionRecord|null=null,activePage='train';
let roundStart:RoundStart|null=null;
let protocol:Protocol='standard';
let strikeCapture:StrikeCalibrationCapture|null=null,strikeCaptureCue='';
const demo=new DemoInput(()=>settings.stance);
document.querySelector('#app')!.innerHTML=`
<header class="app-header"><a class="brand" href="#train" aria-label="Dorm Box 홈"><span class="brand-mark">${icon('box')}</span><span>DORM<span class="slash">/</span>BOX<small>YOUR PERSONAL CORNER</small></span></a><nav aria-label="주 메뉴"><button class="nav active" data-page="train">${icon('target')} 복싱</button><button class="nav" data-page="camp">${icon('target')} 캠프</button><button class="nav" data-page="workout">${icon('steps')} 맨몸 운동</button><button class="nav" data-page="history">${icon('chart')} 기록</button><button class="nav" data-page="data">${icon('data')} 동작 데이터</button></nav><span class="local-badge"><i></i> 영상은 기기 안에서만</span></header>
<main>
<section id="page-train" class="page">
 <div class="page-intro"><div><p class="eyebrow">YOUR ROOM. YOUR RING.</p><h1>오늘도, <span>한 라운드.</span></h1><p class="intro-text">작은 공간에서 만드는 큰 변화. 나만의 리듬으로 시작하세요.</p></div>${cornerArt}</div>
 <div class="mode-grid" role="group" aria-label="훈련 모드">
  <button class="mode-card active" data-mode="mitt" aria-pressed="true"><span><small>01 / TECHNIQUE</small><strong>기본 동작</strong><em>미트에 맞춰, 정확하게.</em></span>${modeArt('mitt')}</button>
  <button class="mode-card" data-mode="steps" aria-pressed="false"><span><small>02 / FOOTWORK</small><strong>스텝 연습</strong><em>가볍고, 리드미컬하게.</em></span>${modeArt('steps')}</button>
  <button class="mode-card" data-mode="duel" aria-pressed="false"><span><small>03 / SPARRING</small><strong>결투</strong><em>피하고, 기회를 잡고.</em></span>${modeArt('duel')}</button>
 </div>
 <div class="training-layout"><div class="training-main">
  <div class="session-header"><div><span class="tiny-label">TRAINING FLOOR</span><h2 id="mode-title">기본 동작 연습</h2></div><span class="source-label" id="source-label">카메라 훈련</span><div class="round-clock">${icon('clock')}<strong id="timer">01:00</strong><span>ROUND 01</span></div></div>
  <div class="stage-grid"><div class="camera-stage"><video id="camera-video" autoplay playsinline muted></video><canvas id="pose-canvas" aria-label="카메라 동작과 판정 영역"></canvas><div class="stage-badges"><span>YOU</span><span id="tracking-badge">카메라 대기</span></div><div id="camera-empty" class="stage-empty"><span class="large-icon">${icon('camera')}</span><strong>카메라를 연결해 주세요</strong><p>얼굴·어깨·팔꿈치·양손만 보이면 돼요.<br>스텝 모드에서만 양발까지 보여 주세요.</p><button id="camera-quick" class="button primary">${icon('camera')} 카메라 연결</button><button id="demo-quick" class="text-button">카메라 없이 먼저 체험하기 ${icon('arrow')}</button></div><div class="camera-footer"><span id="quality">관측 대기</span><span id="latency">— ms</span></div></div><div class="arena-stage"><canvas id="arena-canvas" aria-label="가상 미트와 복싱 상대"></canvas><div class="stage-badges"><span id="arena-name">VIRTUAL MITTS</span><span class="arena-level">TRAINER / 01</span></div><div class="arena-footer"><span id="opponent-state">준비된 가상 미트</span><span>GAME RULES / 2D</span></div></div></div>
  <div class="cue-panel" role="status" aria-live="polite"><div><span class="tiny-label" id="cue-label">GET READY</span><strong id="cue">카메라를 연결하고 준비 자세를 보정하세요</strong><p id="cue-detail">큰 안내를 따라 한 동작씩. 결과에는 판정 이유가 함께 남아요.</p></div><span class="cue-number" id="cue-number">01</span></div>
  <div class="round-progress"><div id="round-progress"></div></div>
  <div class="live-stats"><div><span>성공 / 명중</span><strong id="stat-hits">—</strong></div><div><span>가드 / 회피</span><strong id="stat-defense">—</strong></div><div><span>피격 / 재연습</span><strong id="stat-fails">—</strong></div><div><span>판정 불가</span><strong id="stat-unknown">—</strong></div></div>
  <div id="demo-controls" class="demo-controls" hidden><strong>체험 입력 · 실제 동작 평가와 별도</strong><div>${(['jab','cross','lead-hook','body-jab','body-cross','slip-left','slip-right','duck','step-left','step-right','step-forward','step-back'] as Action[]).map(a=>`<button data-demo="${a}">${ACTION_NAMES[a]}</button>`).join('')}<button id="demo-guard" aria-pressed="false">가드 OFF · G</button></div><p>J 잽 · K 크로스 · H 훅 · B 바디 · A/D 슬립 · S 덕 · 방향키 스텝 · G 가드</p></div>
  <div class="event-strip" id="event-strip"><span class="empty-inline">훈련을 시작하면 동작과 판정이 여기에 표시됩니다.</span></div>
 </div><aside class="setup-panel"><div class="panel-heading"><span class="tiny-label">YOUR SETUP</span><h2>라운드 준비</h2></div>
  <label class="field-label" for="camp-protocol">훈련 프로토콜</label><select id="camp-protocol"><option value="standard">기본 라운드</option><option value="choice">캠프 · 랜덤 선택 반응</option><option value="precision">캠프 · 정밀 타격</option></select><p class="camp-protocol-info" id="camp-protocol-info">내 기준선과 비교하려면 같은 훈련을 반복하세요.</p>
  <label class="field-label" for="dominant">주 사용 손</label><select id="dominant"><option value="right">오른손잡이</option><option value="left">왼손잡이</option></select>
  <p class="field-help" id="stance-help">앞손 잽 · 뒷손 크로스</p>
  <div class="field-row"><div><label class="field-label" for="duration">라운드 시간</label><select id="duration"><option value="30">30초</option><option value="60">1분</option><option value="120">2분</option><option value="180">3분</option></select></div><div><label class="field-label" for="difficulty">난이도</label><select id="difficulty"><option value="1">입문</option><option value="2">보통</option><option value="3">도전</option></select></div></div>
  <div class="divider"></div>
  <button id="connect" class="button secondary full">${icon('camera')} 카메라 연결</button><button id="calibrate" class="button secondary full" disabled>${icon('target')} 준비 자세 보정</button><p class="field-help">5초 준비 후 3초 촬영 · 기본 동작은 상체만</p>
  <button id="flip-camera" class="text-button full" disabled>전·후면 카메라 전환</button>
  <ol class="readiness"><li id="ready-camera"><span>1</span> 카메라 연결</li><li id="ready-calibration"><span>2</span> 준비 자세 보정</li><li id="ready-body"><span>3</span> 동작 관측 확인</li></ol>
  <button id="strike-calibrate" class="button secondary full" disabled>머리·바디 높이 보정</button><p id="strike-calibration-status" class="field-help">선택 · 내 타격 높이에 맞추기. 각 높이마다 5초 준비 후 촬영해요.</p>
  <button id="start" class="button primary full" disabled>${icon('play')} 라운드 시작</button><div class="session-buttons"><button id="pause" class="button secondary" disabled>${icon('pause')} 일시 정지</button><button id="finish" class="button secondary" disabled>${icon('stop')} 종료</button></div>
  <details class="setup-options"><summary>스탠스 · 카메라 · 코치 설정</summary><label class="field-label" for="stance">스탠스</label><select id="stance"><option value="orthodox">오소독스 · 왼손 앞</option><option value="southpaw">사우스포 · 오른손 앞</option></select><label class="field-label" for="device">카메라</label><select id="device"><option value="">기본 카메라</option></select><div class="toggle-list"><label><input type="checkbox" id="mirror"/> 거울 화면</label><label><input type="checkbox" id="skeleton"/> 관절 · 판정 영역 표시</label><label><input type="checkbox" id="sound"/> 음성 동작 안내</label><label><input type="checkbox" id="guardCoach"/> 미트 코치 · 가드 점검</label></div></details>
  <button id="demo-toggle" class="text-button full">카메라 없는 체험 모드</button><p class="setup-note">촬영 영상은 저장·전송하지 않아요. 기록과 직접 수집한 관절 샘플은 이 브라우저에 저장돼요.</p>
 </aside></div>
 <div class="bottom-notes"><div>${icon('shield')}<span><strong>판정 이유를 확인하세요</strong>공격 경로와 가드 영역으로 판정하는 가상 훈련입니다.</span></div><div>${icon('data')}<span><strong>내 동작에 맞게 개선</strong>동작 데이터에서 개인 샘플을 추가하고 인식에 반영하세요.</span></div></div>
</section>
<section id="page-camp" class="page" hidden></section>
<section id="page-workout" class="page" hidden></section>
<section id="page-history" class="page" hidden><div class="page-intro"><div><p class="eyebrow">EVERY ROUND COUNTS.</p><h1>쌓이는 움직임.</h1><p class="intro-text">평가된 순간과 판정 이유까지, 내 브라우저에 남기는 기록.</p></div></div><button class="button secondary" data-page="workout">맨몸 운동 기록 보기</button><div id="history-list"></div></section>
<section id="page-data" class="page" hidden><div class="page-intro"><div><p class="eyebrow">MAKE IT PERSONAL.</p><h1>내 동작을 더 잘 읽도록.</h1><p class="intro-text">개인 관절 샘플로 인식을 보완하고, 촬영 그룹을 나눠 검증하세요.</p></div></div>
 <div class="data-grid"><section class="surface"><p class="tiny-label">PERSONAL MOTION LIBRARY</p><h2>동작 샘플 수집</h2><p>훈련 화면에서 카메라를 연결하세요. 준비 자세에서 시작해 안내 후 한 번의 동작을 수행하고 가드로 돌아오세요.</p><label class="field-label" for="sample-label">동작 라벨</label><select id="sample-label">${Object.entries(ACTION_NAMES).filter(([a])=>!a.startsWith('step')).map(([a,n])=>`<option value="${a}">${n}</option>`).join('')}</select><label class="field-label" for="sample-group">촬영 그룹 · 같은 촬영은 같은 ID</label><input id="sample-group" value="${captureGroup}" maxlength="100"/><div class="button-row"><button id="capture" class="button primary">${icon('camera')} 1초 준비 후 2초 수집</button><button id="new-group" class="button secondary">새 촬영 그룹</button></div><p id="capture-status" class="status-text" role="status">관절 좌표만 저장합니다. 영상은 저장하지 않습니다.</p><details><summary>로컬 영상에서 샘플 추출</summary><p>한 사람의 단일 동작을 담은 0.2~8초 MP4/WebM. 위 라벨과 촬영 그룹을 적용합니다. Hugging Face의 결과 라벨을 잽·훅으로 자동 변환하지 않습니다.</p><label class="file-button">영상 선택<input type="file" id="clip-input" accept="video/mp4,video/webm"/></label></details></section>
 <section class="surface"><p class="tiny-label">EVIDENCE, NOT A GUESS</p><h2>학습과 검증</h2><p>실시간 펀치 후보를 개인 샘플과 DTW로 비교합니다. 일치가 약하면 규칙 인식을 유지합니다. 공개 데이터로 학습된 복싱 모델로 표시하지 않습니다.</p><div class="data-count"><strong id="sample-count">0</strong><span>개인 동작 샘플</span></div><div class="button-row"><button id="evaluate" class="button primary">그룹 분리 평가</button><button id="export-samples" class="button secondary">${icon('download')} 내보내기</button><label class="file-button">샘플 가져오기<input type="file" id="sample-input" accept="application/json,.json"/></label></div><div id="evaluation" class="evaluation" role="status">다른 날 또는 다른 사람의 촬영 그룹이 2개 이상 있어야 평가할 수 있어요.</div><div id="sample-list" class="sample-list"></div></section></div>
 <section class="surface dataset-section"><div class="section-heading"><div><p class="tiny-label">HUGGING FACE / VERIFIED SOURCE</p><h2>복싱 결과 데이터 연구</h2></div><a href="https://huggingface.co/datasets/NealBeans/BoxingDataset" target="_blank" rel="noopener noreferrer" class="button secondary">데이터셋 원문 ↗</a></div><p id="dataset-description">데이터셋 정보를 불러오는 중입니다.</p><div id="dataset-bars" class="dataset-bars"></div><p class="dataset-limit">이 HF 저장소에는 영상 파일이 없습니다. 머리·몸통 타격, 블록, 헛침 메타데이터를 포함하며, 잽·크로스·훅·회피의 정답 라벨은 없습니다. 메타데이터 연구용으로 연결했으며 실시간 분류 학습에 사용하지 않았습니다. 데이터 카드의 사용 범위는 비상업·학술 목적입니다.</p><details><summary>검증된 메타데이터 탐색</summary><div class="button-row"><label for="dataset-label">라벨</label><select id="dataset-label"><option value="all">전체</option></select><button id="export-manifest" class="button secondary">${icon('download')} 전체 매니페스트</button></div><div class="table-scroll"><table><thead><tr><th>동작 결과</th><th>원본 영상 그룹</th><th>구간 (초)</th><th>로컬 영상</th></tr></thead><tbody id="dataset-rows"></tbody></table></div><p>첫 30개 행을 표시합니다. 원본 영상 그룹별로 학습/평가를 나누고, 실제 파일을 확보한 뒤 동작 라벨을 별도로 작성해야 합니다.</p></details></section>
</section>
</main><footer class="app-footer"><span>DORM / BOX</span><p>작은 공간에서, 한 라운드씩.</p><span>LOCAL FIRST · V 0.1</span></footer>
<div id="toast" class="toast" role="status" hidden></div><dialog id="report-dialog"><button id="report-close" class="dialog-close" aria-label="평가 닫기">×</button><div id="report-content"></div><div class="button-row"><button id="report-export" class="button secondary">${icon('download')} 전체 기록 내보내기</button><button id="report-again" class="button primary">다음 라운드 ${icon('arrow')}</button></div></dialog>`;

const camera=new Camera($<HTMLVideoElement>('camera-video'),onFrame,message=>{toast(message);if(session&&!session.finished)session.pause(message);});
const workouts=mountWorkouts($('page-workout'),()=>{camera.stop();cameraConnected=false;calibration=null;detector=null;observation=null;updateReadiness();},toast);
const camp=mountCamp($('page-camp'),launchCamp);
function launchCamp(preset:CampPreset){
  if(session&&!session.finished||roundStart||calibrationCapture||strikeCapture){toast('진행 중인 훈련이나 보정을 종료한 뒤 캠프를 선택해 주세요.');return;}
  protocol=preset.protocol;changeMode(preset.mode);settings.duration=camp.duration();settings.difficulty=1;settings.guardCoach=preset.protocol==='standard';
  $<HTMLSelectElement>('camp-protocol').value=protocol;$<HTMLSelectElement>('duration').value=String(settings.duration);$<HTMLSelectElement>('difficulty').value='1';$<HTMLInputElement>('guardCoach').checked=settings.guardCoach;
  persistSettings();showPage('train');updateHud();toast(preset.name+' 카메라를 연결하고 자세를 보정한 뒤 시작하세요.');
}
let toastTimer=0;
function toast(message:string){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>$('toast').hidden=true,6000);}
function speak(message:string){if(!settings.sound||!('speechSynthesis'in window)||document.hidden)return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(message);u.lang='ko-KR';u.rate=1.05;speechSynthesis.speak(u);}
function persistSettings(){try{saveSettings(settings);}catch{toast('설정을 저장하지 못했습니다. 현재 라운드는 계속 사용할 수 있어요.');}}
function showPage(page:string){if(page==='camp')camp.refresh(records);if(page!=='train'){strikeCapture=null;if(roundStart){roundStart=null;speechSynthesis?.cancel();}if(session&&!session.finished)session.pause('다른 화면으로 이동해 라운드를 일시 정지했어요.');}activePage=page;workouts.setActive(page==='workout');for(const p of ['train','camp','workout','history','data'])$(`page-${p}`).hidden=p!==page;document.querySelectorAll<HTMLButtonElement>('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));if(page==='history')renderHistory();if(page==='data')renderSamples();}
function changeMode(next:Mode){if(strikeCapture||roundStart||session&&!session.finished){toast('진행 중인 보정이나 라운드를 종료한 뒤 모드를 바꿔 주세요.');return;}
  if((mode==='steps')!==(next==='steps')){calibration=null;detector=null;observation=null;}
  calibrationCapture=null;calibrationError='';mode=next;$('calibrate').innerHTML=`${icon('target')} 준비 자세 보정`;
  if(source==='demo')enableDemo();
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===mode);b.setAttribute('aria-pressed',String(b.dataset.mode===mode));});$('mode-title').textContent=`${modeNames[mode]}${mode==='mitt'?' 연습':''}`;$('arena-name').textContent=mode==='mitt'?'VIRTUAL MITTS':mode==='steps'?'FOOTWORK GRID':'SPARRING PARTNER';lastCue='';updateHud();}
async function connectCamera(){
  if(connecting)return;if(session&&!session.finished){toast('라운드를 종료한 뒤 카메라를 변경해 주세요.');return;}
  workouts.stopCamera();
  connecting=true;source='camera';cameraConnected=false;calibrationCapture=null;calibrationError='';calibration=null;detector=null;frame=null;observation=null;demo.reset();$('calibrate').innerHTML=`${icon('target')} 준비 자세 보정`;$('connect').textContent='카메라 · 자세 모델 연결 중…';updateReadiness();
  try{await camera.start(settings.deviceId,settings.facingMode??'user');cameraConnected=true;$('camera-empty').hidden=true;const devices=await navigator.mediaDevices.enumerateDevices();$<HTMLSelectElement>('device').innerHTML='<option value="">기본 카메라</option>'+devices.filter(d=>d.kind==='videoinput').map((d,i)=>`<option value="${esc(d.deviceId)}">${esc(d.label||`카메라 ${i+1}`)}</option>`).join('');$<HTMLSelectElement>('device').value=settings.deviceId;toast('카메라가 연결됐어요. 준비 자세 보정을 눌러 주세요.');}
  catch(error){camera.stop();$('camera-empty').hidden=false;toast(error instanceof DOMException&&error.name==='NotAllowedError'?'카메라 권한이 거부됐습니다. 브라우저에서 권한을 허용한 뒤 다시 연결해 주세요.':error instanceof Error?error.message:'카메라를 연결할 수 없습니다.');}
  finally{connecting=false;$('connect').innerHTML=`${icon('camera')} ${cameraConnected?'카메라 다시 연결':'카메라 연결'}`;updateReadiness();}
}
function enableDemo(){
  if(session&&!session.finished){toast('라운드를 종료한 뒤 체험 모드로 바꿔 주세요.');return;}
  camera.stop();cameraConnected=false;source='demo';calibrationCapture=null;calibrationError='';demo.reset();frame=demo.frame(performance.now());$('calibrate').innerHTML=`${icon('target')} 준비 자세 보정`;
  const initial=Array.from({length:25},(_,i)=>({...frame!,t:frame!.t-1200+i*50}));calibration=calibrate(initial,settings.stance,mode==='steps'?'full':'upper',mode==='steps');detector=new MotionDetector(calibration);observation=observe(frame,calibration);$('camera-empty').hidden=true;$('demo-controls').hidden=false;toast('체험 모드입니다. 버튼이나 키보드로 동작을 입력하세요. 실제 카메라 평가는 하지 않습니다.');updateReadiness();
}
function startCalibration(){
  if(!cameraConnected||source!=='camera'){toast('먼저 카메라를 연결해 주세요.');return;}
  if(session&&!session.finished)return;
  calibrationCapture=new CalibrationCapture(performance.now(),settings.stance,mode==='steps'?'full':'upper',mode==='steps');calibrationAnnounced=false;calibrationError='';calibration=null;detector=null;observation=null;$('calibrate').textContent='5초 뒤 촬영 · 자세를 잡으세요';speak('5초 뒤 촬영합니다. 자세를 잡고 가드를 올려 주세요');updateReadiness();updateHud();
}
function onFrame(next:PoseFrame){
  frame=next;
  calibrationCapture?.ingest(next);
  if(calibration){
    observation=observe(next,calibration);
    strikeCapture?.ingest(observation);
    let motions:Motion[]=[];
    if(source==='camera'&&observation.valid){const features=rawFeature(next,settings.stance,calibration.trackingRegion);motions=detector?.update(observation,features)??[];if(captureFrames&&next.t>=captureStart&&next.t<=captureDeadline)captureFrames.push(features);}
    else if(source==='demo')motions=demo.drain();
    if(!observation.valid)detector?.reset();
    if(session&&!session.finished)session.ingest(observation,motions);
  }
}
function updateReadiness(){
  const live=cameraConnected||source==='demo',good=!!observation?.valid&&(mode!=='steps'||!!observation?.feetValid&&!!calibration?.feetVisible),running=!!session&&!session.finished;
  $('ready-camera').classList.toggle('ready',live);$('ready-calibration').classList.toggle('ready',!!calibration);$('ready-body').classList.toggle('ready',good);
  const busy=running||!!calibrationCapture||!!roundStart||!!strikeCapture;
  $<HTMLSelectElement>('camp-protocol').disabled=busy||mode!=='mitt';
  $('camp-protocol-info').textContent=mode!=='mitt'?'선택 반응·정밀 타격은 기본 동작 모드에서 사용해요.':protocol==='choice'?'잽·크로스·바디를 랜덤으로 지시해요. 순서를 예상하지 말고 신호를 확인하세요.':protocol==='precision'?'허용 타격 높이를 좁혀 정확도를 연습해요. 머리·바디 높이 보정을 먼저 권장합니다.':'내 기준선과 비교하려면 같은 훈련을 반복하세요.';
  $<HTMLButtonElement>('strike-calibrate').disabled=!strikeCapture&&(busy||!calibration||mode==='steps'||source!=='camera'||!cameraConnected);
  $('strike-calibrate').textContent=strikeCapture?'높이 보정 취소':calibration?.strikeLevels?'머리·바디 높이 다시 보정':'머리·바디 높이 보정';
  $('strike-calibration-status').textContent=calibration?.strikeLevels?'개인 타격 높이 적용 중 · 카메라 각도나 서는 위치가 바뀌면 다시 보정하세요.':'선택 · 내 타격 높이에 맞추기. 각 높이마다 5초 준비 후 촬영해요.';
  $<HTMLButtonElement>('calibrate').disabled=!cameraConnected||busy;
  $<HTMLButtonElement>('start').disabled=!canRequestRound(live,calibration,mode,settings.stance,busy);
  $<HTMLButtonElement>('connect').disabled=busy||connecting;
  $<HTMLButtonElement>('camera-quick').disabled=busy||connecting;
  $<HTMLButtonElement>('flip-camera').disabled=busy||connecting||!cameraConnected;
  for(const id of ['demo-toggle','demo-quick'])$<HTMLButtonElement>(id).disabled=busy;
  for(const id of ['dominant','stance','duration','difficulty','device','guardCoach'])$<HTMLInputElement>(id).disabled=busy;
  $<HTMLButtonElement>('pause').disabled=!running||!!roundStart;$<HTMLButtonElement>('finish').disabled=!running&&!roundStart;
  $('finish').innerHTML=`${icon('stop')} ${roundStart?(roundStart.kind==='resume'?'재개 취소':'시작 취소'):'종료'}`;
  $('source-label').textContent=source==='demo'?'체험 · 가상 입력':'카메라 훈련';$('source-label').classList.toggle('demo',source==='demo');$('demo-controls').hidden=source!=='demo';
}
function startRound(){
  if(!canRequestRound(cameraConnected||source==='demo',calibration,mode,settings.stance,!!strikeCapture||!!roundStart||!!calibrationCapture||!!session&&!session.finished)){toast('카메라 연결과 현재 모드의 자세 보정을 먼저 완료해 주세요.');return;}
  roundStart=new RoundStart(performance.now(),'start',mode);speak('5초 뒤 시작합니다. 자리로 돌아가 가드를 올려 주세요');updateHud();
}
async function finishRound(completed=false){
  if(roundStart){roundStart=null;speechSynthesis?.cancel();updateHud();return;}
  if(!session||session.finished&&report?.id===session.record.id)return;
  session.finish(completed);report=session.record;
  try{await saveSession(report);records=await listSessions();}catch{toast('기록을 저장하지 못했습니다. 평가 창에서 전체 기록을 내보내 주세요.');}
  updateReadiness();renderReport(report);$<HTMLDialogElement>('report-dialog').showModal();speak('라운드 종료');
}
function pauseRound(){if(!session||session.finished||roundStart)return;if(session.paused){roundStart=new RoundStart(performance.now(),'resume',mode);speak('5초 뒤 계속합니다. 자리로 돌아가 주세요');}else{session.pause();speechSynthesis?.cancel();}updateHud();}
function updateHud(){
  const remaining=session&&!session.finished?session.remaining:settings.duration;
  $('timer').textContent=`${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`;
  const good=!!observation?.valid,feet=!!observation?.feetValid;
  $('tracking-badge').textContent=source==='demo'?'DEMO INPUT':good?(calibration?.trackingRegion==='upper'?'상체 관측':feet?'전신 관측':'상체 관측'):cameraConnected?'자세 찾는 중':'카메라 대기';
  $('quality').textContent=source==='demo'?'가상 관절 입력':observation?`관절 가시성 ${Math.round(observation.quality*100)}%`:'관측 대기';
  $('latency').textContent=frame?`${Math.round(performance.now()-frame.t)} ms`:'— ms';
  $('round-progress').style.width=`${(session?.progress??0)*100}%`;
  let cue='카메라를 연결하고 준비 자세를 보정하세요',detail='큰 안내를 따라 한 동작씩. 결과에는 판정 이유가 함께 남아요.',label='GET READY';
  if(roundStart){const seconds=roundStart.remaining(performance.now());cue=seconds?`${seconds}초 뒤 ${roundStart.kind==='resume'?'계속합니다':'시작합니다'}`:'자세가 보이면 자동으로 시작해요';detail=seconds?'마우스에서 손을 떼고 자리로 돌아가 가드를 올리세요. 준비 시간은 라운드에 포함되지 않아요.':mode==='steps'?'양발까지 화면에 들어오게 서 주세요. 다시 버튼을 누를 필요는 없어요.':'얼굴·어깨·팔꿈치·양손이 보이게 서 주세요. 다시 버튼을 누를 필요는 없어요.';label='GET IN POSITION';}
  else if(strikeCapture){const status=strikeCapture.status(performance.now());cue=status.cue;detail=status.detail;label='YOUR PUNCH HEIGHT';}
  else if(calibrationCapture){const status=calibrationCapture.status(performance.now());cue=status.cue;detail=status.detail;label=status.label;$('calibrate').textContent=cue;}
  else if(calibrationError){cue='자세 보정을 마치지 못했어요';detail=calibrationError;label='CHECK CAMERA';}
  else if(session&&!session.finished){
    if(session.paused){cue='일시 정지';detail=session.pauseReason;label='PAUSED';}
    else if(mode==='mitt'&&session.attack){
      cue='가드 올리세요! · 코치가 점검합니다';detail='가드가 내려가 코치가 가상 펀치를 보냅니다. 가드를 올리거나 회피하세요.';label='GUARD CHECK';
    }
    else if(mode==='duel'){
      const a=session.attack;
      if(a){cue=`${a.level==='body'?'몸통':a.kind==='hook'?'머리 훅':'머리 스트레이트'} 공격 · ${session.elapsed<a.release?'준비':'회피 또는 가드'}`;detail=a.kind==='hook'?'공격 높이 아래로 낮추거나 해당 방향을 가드하세요.':'주황 공격 영역 밖으로 이동하거나 해당 방향을 가드하세요.';label=session.elapsed<a.release?'READ THE ATTACK':'DEFEND';}
      else {cue=session.opponentState==='open'?'상대가 열렸어요 · 반격하세요':session.opponentState==='guard-head'?'상대 머리 가드 · 몸통을 노려보세요':session.opponentState==='guard-body'?'상대 몸통 가드 · 머리를 노려보세요':'상대가 이동 중이에요';detail='공격 종류와 높이를 읽고 열린 목표를 선택하세요.';label='YOUR TURN';}
    }else if(session.drill){cue=ACTION_NAMES[session.drill.action];detail=session.drill.resolved?'준비 자세로 돌아와 다음 동작을 기다리세요.':mode==='steps'?'양발이 보이게, 발 간격을 유지하며 이동하세요. 전후 이동은 영상상 추정입니다.':'한 번 공격하고 가드로 복귀하세요. 회피는 기준 위치로 돌아오면 다시 인식합니다.';label=session.drill.resolved?'RETURN TO GUARD':'NEXT MOVE';}
  }else if(calibration){cue=mode==='steps'&&(!feet||!calibration.feetVisible)?'양발이 보이게 조절한 뒤 다시 보정하세요':'준비됐어요. 한 라운드 시작할까요?';detail=source==='demo'?'체험 버튼 또는 키보드로 공격과 방어를 입력하세요.':calibration.trackingRegion==='upper'?'상체 보정 완료. 하체가 안 보여도 라운드를 시작할 수 있어요.':'준비 자세 보정이 완료됐어요. 시작 버튼을 눌러 주세요.';}
  else if(cameraConnected){cue=mode==='steps'?'양발까지 보이게 서고 자세 보정을 눌러 주세요':'상체가 보이게 서고 자세 보정을 눌러 주세요';detail='보정을 누르면 5초 뒤 촬영합니다. 얼굴·어깨·팔꿈치·양손이 보이게 가드를 올리세요.';}
  if($('cue').textContent!==cue){
    $('cue').textContent=cue;
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('cue').animate([{opacity:.45,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:260,easing:'ease-out'});
  }
  if($('cue-detail').textContent!==detail)$('cue-detail').textContent=detail;
  if($('cue-label').textContent!==label)$('cue-label').textContent=label;
  $('cue').closest<HTMLElement>('.cue-panel')!.dataset.defense=String(label==='GUARD CHECK'||label==='DEFEND');
  if(!roundStart&&session&&!session.finished&&!session.paused&&cue!==lastCue){lastCue=cue;speak(cue);}
  $('cue-number').textContent=mode==='mitt'?'01':mode==='steps'?'02':'03';
  $<HTMLButtonElement>('pause').innerHTML=`${icon(session?.paused?'play':'pause')} ${session?.paused?'계속하기':'일시 정지'}`;
  const state=session?.opponentState??'open';$('opponent-state').textContent=mode==='mitt'?'가상 미트 · 동작과 높이':mode==='steps'?'바닥 이동 · 영상 좌표 추정':state==='open'?'열린 목표':state==='evade'?'상대 회피':state==='guard-head'?'머리 가드':'몸통 가드';
  if(session){
    const s=summarize({...session.record,duration:session.elapsed});
    $('stat-hits').textContent=String(mode==='duel'?s.userHits:s.successes);$('stat-defense').textContent=mode==='duel'||mode==='mitt'?`${s.guard} / ${s.evade}`:'—';$('stat-fails').textContent=String(mode==='duel'?s.taken:s.failures+s.taken);$('stat-unknown').textContent=String(s.unknown);
    if(lastEventCount!==session.record.events.length){lastEventCount=session.record.events.length;renderEvents();}
  }
  updateReadiness();
}
function renderEvents(){
  const events=session?.record.events.slice(-4).reverse()??[];
  $('event-strip').innerHTML=events.length?events.map(e=>`<div class="event ${e.outcome}"><span class="event-tag">${esc(OUTCOME_NAMES[e.outcome])}</span><strong>${esc(ACTION_NAMES[e.action as Action]??e.action)}</strong><span>${esc(e.reason)}</span></div>`).join(''):'<span class="empty-inline">첫 동작을 기다리고 있어요.</span>';
}
function renderReport(r:SessionRecord){
  const s=summarize(r),isDuel=r.mode==='duel';
  const metric=(label:string,value:string,sub='')=>`<div class="report-metric"><span>${label}</span><strong>${value}</strong><small>${sub}</small></div>`;
  const feedback:string[]=[];
  if(s.coverage<.8)feedback.push('관측 시간이 부족해 종합 점수를 보류했어요. 조명과 카메라 배치를 먼저 조절하세요.');
  if(s.taken>0)feedback.push(`피격 ${s.taken}회. 공격 예고와 주황 경로를 보고 타격 구간 전에 이동해 보세요.`);
  if(r.events.some(e=>e.guardKept===false))feedback.push(r.mode==='steps'?'스텝 중 가드가 내려간 동작이 있어요. 다음 라운드는 이동하면서 가드 유지에 집중하세요.':'공격 중 반대 손 가드가 내려간 동작이 있어요. 다음 라운드는 반대 손 유지에 집중하세요.');
  if(r.events.some(e=>e.reason.includes('발 교차')))feedback.push('발 교차 또는 발 간격 경고가 있었어요. 좌우 스텝부터 천천히 반복하세요.');
  if(!feedback.length)feedback.push('같은 스탠스와 난이도로 반복하고, 개인 동작 샘플을 추가해 인식 결과를 비교해 보세요.');
  const byAction=new Map<string,{good:number;all:number}>();for(const e of r.events.filter(e=>e.actor!=='opponent'&&e.outcome!=='unknown')){const v=byAction.get(e.action)??{good:0,all:0};v.all++;if(e.outcome==='success'||e.outcome==='hit')v.good++;byAction.set(e.action,v);}
  const coach=r.events.filter(e=>e.actor==='opponent'&&e.action==='코치 가드 점검');
  $('report-content').innerHTML=`<p class="eyebrow">ROUND COMPLETE</p><h2>한 라운드, 한 걸음.</h2><p class="report-subtitle">${modeNames[r.mode]} · ${r.stance==='orthodox'?'오소독스':'사우스포'} · ${Math.round(r.duration/1000)}초 · ${r.source==='demo'?'체험 기록':'카메라 기록'}${r.completed?'':' · 중도 종료'}</p><div class="report-top"><div class="score-circle" style="--score:${s.score??0}%"><div><strong>${s.score??'—'}</strong><span>${s.score===null?'평가 보류':'가상 훈련 점수'}</span></div></div><div><strong class="report-quality">관측 시간 ${Math.round(s.coverage*100)}%</strong><p>평가 시간 ${(r.observedMs/1000).toFixed(1)}초 / 전체 ${(r.duration/1000).toFixed(1)}초<br>판정 불가 ${s.unknown}건 · 판정 가능한 결과만 점수에 반영</p><p>${r.source==='demo'?'이 기록은 키보드/버튼 체험 결과이며 실제 동작 평가가 아닙니다.':'점수는 앱의 가상 경기 규칙에 따른 결과입니다. 실제 타격력과 기술 숙련도를 측정하지 않습니다.'}</p></div></div><div class="report-metrics">${isDuel?metric('내 명중',String(s.userHits),`${s.userAttempts}회 공격 시도`)+metric('내 피격',String(s.taken),`${s.opponentAttempts}회 상대 공격`)+metric('가드 / 회피',`${s.guard} / ${s.evade}`,`방어율 ${Math.round(s.defenseRate*100)}% · 유효 위협 기준`)+metric('내 명중률',`${Math.round(s.hitRate*100)}%`,`${s.userAttempts-s.userUnknown}회 유효 판정 기준`):metric('성공 동작',String(s.successes))+metric('다시 연습',String(s.failures))+metric('평균 반응',s.reaction===null?'—':`${s.reaction}ms`)+metric('가드 유지',`${Math.round(s.guardRate*100)}%`,'관측된 반대 손 위치 기준')}</div>${isDuel?`<p class="report-equation">내 공격: 명중 ${s.userHits} + 상대 가드 ${s.userBlocked} + 상대 회피 ${s.userEvaded} + 헛침 ${s.userMiss} + 불가 ${s.userUnknown} = ${s.userAttempts}<br>상대 공격: 피격 ${s.taken} + 내 가드 ${s.guard} + 내 회피 ${s.evade} + 헛침 ${s.opponentMiss} + 불가 ${s.opponentUnknown} = ${s.opponentAttempts}</p>`:''}<h3>다음 라운드의 포인트</h3><ul class="feedback-list">${feedback.slice(0,2).map(f=>`<li>${esc(f)}</li>`).join('')}</ul>${byAction.size?`<div class="action-bars">${[...byAction].map(([a,v])=>`<div><span>${esc(ACTION_NAMES[a as Action]??a)}</span><div><i style="width:${v.good/v.all*100}%"></i></div><strong>${v.good}/${v.all}</strong></div>`).join('')}</div>`:''}<details class="report-events"><summary>모든 동작과 판정 근거 · ${r.events.length}건</summary>${r.events.length?r.events.map(e=>`<div class="report-event"><span>${(e.t/1000).toFixed(1)}s</span><strong>${esc(ACTION_NAMES[e.action as Action]??e.action)} · ${OUTCOME_NAMES[e.outcome]}</strong><p>${esc(e.reason)}</p></div>`).join(''):'<p>아직 평가된 동작이 없습니다.</p>'}</details>`;
  if(r.mode==='mitt'&&coach.length){
    const p=document.createElement('p');p.className='report-equation';p.textContent=`코치 가드 점검 ${coach.length}회 · 피격 ${coach.filter(e=>e.outcome==='hit').length} · 가드 ${coach.filter(e=>e.outcome==='blocked').length} · 회피 ${coach.filter(e=>e.outcome==='evaded').length} · 판정 불가 ${coach.filter(e=>e.outcome==='unknown').length}`;
    $('report-content').querySelector('.report-metrics')!.after(p);
  }
  const technique=summarizeTechnique(r);
  const detail=document.createElement('p');detail.className='report-equation';
  if(r.mode==='steps'){
    detail.textContent=technique.stepSamples?`스텝 관측 ${technique.stepSamples}회 · 발 교차 추정 ${technique.crosses}회 · 평균 발 간격 ${technique.footWidth!.toFixed(2)} 어깨폭 · 머리/골반 편차 ${technique.headSway!.toFixed(2)} 어깨폭. 영상 투영값이며 실제 체중 분배를 측정하지 않습니다.`:'평가 가능한 스텝 관측이 아직 없습니다.';
    const sub=$('report-content').querySelector('.report-metric:last-child small');if(sub)sub.textContent='이동 중 관측된 가드 위치 기준';
  }else detail.textContent=technique.guardRecovery===null?'공격 후 가드 복귀: 아직 연속 관측으로 확인한 표본이 없습니다.':`공격 후 평균 가드 복귀 ${technique.guardRecovery}ms · 연속 관측된 ${technique.recoverySamples}개 공격 기준`;
  $('report-content').querySelector('.report-metrics')!.after(detail);
  appendCampReport($('report-content'),r,records,async next=>{await saveSession(next);records=await listSessions();if(report?.id===next.id)report=next;camp.refresh(records);});
}
function renderHistory(){
  $('history-list').innerHTML=records.length?`<div class="history-summary"><strong>${records.length}</strong><span>저장된 라운드</span><p>카메라와 체험 기록은 각각 표시됩니다. 같은 모드·스탠스·난이도로 비교하세요.</p></div><div class="history-grid">${records.map(r=>{const s=summarize(r);return `<article class="surface history-card"><span class="tiny-label">${r.source==='demo'?'DEMO':'CAMERA'} / ${esc(r.stance.toUpperCase())}</span><h2>${modeNames[r.mode]}</h2><p>${new Date(r.startedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} · ${Math.round(r.duration/1000)}초</p><div class="history-score"><strong>${s.score??'—'}</strong><span>관측 ${Math.round(s.coverage*100)}%<br>${r.mode==='duel'?`명중 ${s.userHits} · 피격 ${s.taken}`:`성공 ${s.successes} · 재연습 ${s.failures}`}</span></div><div class="button-row"><button class="button secondary" data-report="${esc(r.id)}">평가 보기</button><button class="text-button" data-delete-record="${esc(r.id)}">기록 삭제</button></div></article>`;}).join('')}</div>`:'<div class="empty-state">'+icon('chart')+'<h2>첫 라운드를 기다리고 있어요.</h2><p>훈련을 마치면 동작과 판정 이유가 여기에 쌓입니다.</p><button class="button primary" data-page="train">훈련 시작하기</button></div>';
}
function renderSamples(){
  $('sample-count').textContent=String(samples.length);
  $('sample-list').innerHTML=samples.length?samples.slice(-12).reverse().map(s=>`<div><span><strong>${esc(ACTION_NAMES[s.label])}</strong><small>${esc(s.sourceGroup.slice(0,16))} · ${s.sequence.length} frames</small></span><button class="text-button" data-delete-sample="${esc(s.id)}">삭제</button></div>`).join(''):'<p>아직 저장한 샘플이 없습니다. 동작별로 여러 번 수집하세요.</p>';
}
async function captureSample(){
  if(source!=='camera'||!cameraConnected||!calibration||!observation?.valid){toast('훈련 화면에서 실제 카메라 연결과 준비 자세 보정을 먼저 해 주세요.');return;}
  if(session&&!session.finished){toast('라운드를 종료한 뒤 샘플을 수집해 주세요.');return;}
  if(captureFrames)return;
  captureGroup=$<HTMLInputElement>('sample-group').value.trim();if(!captureGroup){toast('촬영 그룹 ID를 입력해 주세요.');return;}
  captureLabel=$<HTMLSelectElement>('sample-label').value as Action;captureFrames=[];captureStart=performance.now()+1000;captureDeadline=captureStart+2000;$<HTMLButtonElement>('capture').disabled=true;$('capture-status').textContent='1초 뒤 시작 · 한 번 동작하고 가드로 돌아오세요.';speak(`${ACTION_NAMES[captureLabel]}. 준비`);
}
async function finalizeCapture(){
  const sequence=trimSequence(captureFrames??[]);captureFrames=null;$<HTMLButtonElement>('capture').disabled=false;
  if(sequence.length<8){$('capture-status').textContent='관측이 부족해 저장하지 않았습니다. 준비 자세에서 다시 수집해 주세요.';return;}
  const s:TrainingSample={id:crypto.randomUUID(),label:captureLabel,sourceGroup:captureGroup,stance:settings.stance,trackingRegion:calibration?.trackingRegion??'full',sequence,createdAt:new Date().toISOString()};
  try{await saveSample(s);samples=await listSamples();detector=calibration?new MotionDetector(calibration,samples):null;$('capture-status').textContent=`${ACTION_NAMES[s.label]} 샘플 저장 · ${sequence.length}프레임. 다음 라운드의 펀치 인식에 반영됩니다.`;renderSamples();}catch{toast('샘플을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.');}
}
interface ManifestRow {id:string;label:string;sourceGroup:string;start:number;end:number;localVideoAvailable:boolean}
let manifest:ManifestRow[]=[];
async function loadDataset(){
  try{
    const [summaryResponse,manifestResponse]=await Promise.all([fetch('/data/huggingface-summary.json'),fetch('/data/boxing-manifest.json')]);if(!summaryResponse.ok||!manifestResponse.ok)throw new Error('Missing dataset files');
    const summary=await summaryResponse.json() as {rows:number;sourceVideos:number;labels:Record<string,number>;revision:string};manifest=await manifestResponse.json();
    $('dataset-description').textContent=`NealBeans/BoxingDataset · ${summary.rows.toLocaleString()}개 행 · 원본 ${summary.sourceVideos}개 그룹 · 고정 리비전 ${summary.revision.slice(0,8)}. 파일 구성을 직접 확인하고 메타데이터를 가져왔습니다.`;
    const max=Math.max(...Object.values(summary.labels));$('dataset-bars').innerHTML=Object.entries(summary.labels).map(([label,count])=>`<div><span>${esc(label)}</span><div><i style="width:${count/max*100}%"></i></div><strong>${count}</strong></div>`).join('');
    $<HTMLSelectElement>('dataset-label').innerHTML='<option value="all">전체</option>'+Object.keys(summary.labels).map(l=>`<option>${esc(l)}</option>`).join('');renderManifest();
  }catch{$('dataset-description').textContent='로컬 데이터셋 파일을 불러오지 못했습니다. npm run datasets로 동기화한 뒤 다시 열어 주세요.';}
}
function renderManifest(){const label=$<HTMLSelectElement>('dataset-label').value;$('dataset-rows').innerHTML=manifest.filter(m=>label==='all'||m.label===label).slice(0,30).map(m=>`<tr><td>${esc(m.label)}</td><td>${esc(m.sourceGroup)}</td><td>${m.start.toFixed(2)}–${m.end.toFixed(2)}</td><td>HF에 없음</td></tr>`).join('');}

document.addEventListener('click',async e=>{
  const b=(e.target as HTMLElement).closest<HTMLElement>('button');if(!b)return;
  if(b.dataset.page){showPage(b.dataset.page);return;}
  if(b.dataset.mode){changeMode(b.dataset.mode as Mode);return;}
  if(b.dataset.demo){demo.act(b.dataset.demo as Action,performance.now());return;}
  if(b.dataset.report){report=records.find(r=>r.id===b.dataset.report)??null;if(report){renderReport(report);$<HTMLDialogElement>('report-dialog').showModal();}return;}
  if(b.dataset.deleteRecord){await deleteSession(b.dataset.deleteRecord);records=await listSessions();renderHistory();toast('선택한 기록을 삭제했어요.');return;}
  if(b.dataset.deleteSample){await deleteSample(b.dataset.deleteSample);samples=await listSamples();detector=calibration?new MotionDetector(calibration,samples):null;renderSamples();return;}
});
for(const id of ['connect','camera-quick'])$(id).onclick=()=>void connectCamera();
for(const id of ['demo-toggle','demo-quick'])$(id).onclick=enableDemo;
$('camp-protocol').onchange=()=>{protocol=$<HTMLSelectElement>('camp-protocol').value as Protocol;updateHud();};
$('calibrate').onclick=startCalibration;$('start').onclick=startRound;$('pause').onclick=pauseRound;$('finish').onclick=()=>void finishRound();
$('flip-camera').onclick=()=>{settings.facingMode=settings.facingMode==='environment'?'user':'environment';settings.deviceId='';settings.mirror=settings.facingMode==='user';$<HTMLInputElement>('mirror').checked=settings.mirror;persistSettings();void connectCamera();};
$('strike-calibrate').onclick=()=>{
  if(strikeCapture){strikeCapture=null;detector?.reset();speechSynthesis?.cancel();toast('높이 보정을 취소했어요. 기존 보정은 유지됩니다.');updateHud();return;}
  if(!calibration||!cameraConnected||mode==='steps'||calibrationCapture||roundStart||session&&!session.finished)return;
  strikeCapture=new StrikeCalibrationCapture(performance.now(),calibration);strikeCaptureCue='';updateHud();
};
$('report-close').onclick=()=>$<HTMLDialogElement>('report-dialog').close();$('report-again').onclick=()=>{$<HTMLDialogElement>('report-dialog').close();showPage('train');startRound();};
$('report-export').onclick=()=>{if(report)downloadJson(`dorm-box-round-${report.id}.json`,report);};
$('demo-guard').onclick=()=>{demo.guard=!demo.guard;$('demo-guard').textContent=`가드 ${demo.guard?'ON':'OFF'} · G`;$('demo-guard').setAttribute('aria-pressed',String(demo.guard));};
for(const id of ['dominant','stance','duration','difficulty','mirror','skeleton','sound','guardCoach','device']){
  const input=$(id) as HTMLInputElement|HTMLSelectElement;
  if(['mirror','skeleton','sound','guardCoach'].includes(id))(input as HTMLInputElement).checked=settings[id as 'mirror'];else input.value=String(settings[id==='device'?'deviceId':id as 'stance']);
  input.addEventListener('change',()=>{
    if(id==='dominant'){settings.dominant=input.value as 'left'|'right';settings.stance=settings.dominant==='left'?'southpaw':'orthodox';$<HTMLSelectElement>('stance').value=settings.stance;calibration=null;detector=null;}
    else if(id==='stance'){settings.stance=input.value as 'orthodox'|'southpaw';calibration=null;detector=null;}
    else if(id==='duration')settings.duration=Number(input.value);
    else if(id==='difficulty')settings.difficulty=Number(input.value);
    else if(id==='device'){settings.deviceId=input.value;calibration=null;detector=null;}
    else settings[id as 'mirror'|'skeleton'|'sound'|'guardCoach']=(input as HTMLInputElement).checked;
    persistSettings();if(id==='device'&&cameraConnected)void connectCamera();if(source==='demo'&&(id==='stance'||id==='dominant'))enableDemo();updateHud();
  });
}
$('capture').onclick=()=>void captureSample();$('new-group').onclick=()=>{captureGroup=crypto.randomUUID();$<HTMLInputElement>('sample-group').value=captureGroup;};
$('export-samples').onclick=()=>downloadJson('dorm-box-motion-samples.json',{schemaVersion:1,featureVersion:'body-normalized-27-v1',samples});
$('evaluate').onclick=()=>{try{const result=evaluateSamples(samples);$('evaluation').innerHTML=`<strong>촬영 그룹 제외 평가 · ${result.groups}그룹</strong><p>정확도 ${Math.round(result.accuracy*100)}% · 정답 ${result.correct}/${result.total} · 분류 보류 ${result.unknown}<br>같은 촬영 그룹은 학습과 검증에 함께 사용하지 않았습니다.</p><pre>${esc(JSON.stringify(result.confusion,null,2))}</pre>`;}catch(error){$('evaluation').textContent=error instanceof Error?error.message:'평가할 수 없습니다.';}};
$<HTMLInputElement>('sample-input').onchange=async e=>{const input=e.target as HTMLInputElement,file=input.files?.[0];if(!file)return;try{if(file.size>15_000_000)throw new Error('15MB 이하의 샘플 JSON을 사용해 주세요.');const value=JSON.parse(await file.text());const count=await importSamples(Array.isArray(value)?value:value.samples);samples=await listSamples();detector=calibration?new MotionDetector(calibration,samples):null;renderSamples();toast(`${count}개 샘플을 가져왔어요.`);}catch(error){toast(error instanceof Error?error.message:'샘플을 읽을 수 없습니다.');}finally{input.value='';}};
$<HTMLInputElement>('clip-input').onchange=async e=>{const input=e.target as HTMLInputElement,file=input.files?.[0];if(!file)return;try{const group=$<HTMLInputElement>('sample-group').value.trim();if(!group)throw new Error('원본 영상의 촬영 그룹을 입력해 주세요.');input.disabled=true;const sample=await extractClip(file,$<HTMLSelectElement>('sample-label').value as Action,settings.stance,group,n=>$('capture-status').textContent=`로컬 영상에서 관절 추출 중 · ${n}%`);await saveSample(sample);samples=await listSamples();detector=calibration?new MotionDetector(calibration,samples):null;renderSamples();$('capture-status').textContent=`${file.name}에서 ${sample.sequence.length}프레임 추출 · 영상은 저장하지 않았습니다.`;}catch(error){toast(error instanceof Error?error.message:'영상을 처리하지 못했습니다.');}finally{input.disabled=false;input.value='';}};
$('dataset-label').onchange=renderManifest;$('export-manifest').onclick=()=>downloadJson('huggingface-boxing-manifest.json',manifest);
document.addEventListener('keydown',e=>{
  if(['INPUT','SELECT','TEXTAREA'].includes((e.target as HTMLElement).tagName)||$<HTMLDialogElement>('report-dialog').open)return;
  if(e.code==='Space'&&session&&!session.finished){e.preventDefault();pauseRound();return;}
  if(source!=='demo'||e.repeat||activePage!=='train')return;
  if(e.key.toLowerCase()==='g'){$('demo-guard').click();return;}
  const actions:Record<string,Action>={j:'jab',k:'cross',h:'lead-hook',b:'body-jab',a:'slip-left',d:'slip-right',s:'duck',ArrowLeft:'step-left',ArrowRight:'step-right',ArrowUp:'step-forward',ArrowDown:'step-back'};
  const a=actions[e.key]??actions[e.key.toLowerCase()];if(a){e.preventDefault();demo.act(a,performance.now());}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){roundStart=null;strikeCapture=null;if(session&&!session.finished)session.pause('화면을 벗어나 라운드를 일시 정지했어요.');speechSynthesis?.cancel();}});
window.addEventListener('beforeunload',()=>{camera.destroy();workouts.destroy();});
async function loop(t:number){
  workouts.tick(t);
  if(source==='demo'&&t-lastDemo>45){lastDemo=t;onFrame(demo.frame(t));}
  if(strikeCapture){
    strikeCapture.update(t);
    const key=`${strikeCapture.stage}-${t<strikeCapture.captureAt?'prepare':'capture'}`;
    if(key!==strikeCaptureCue){strikeCaptureCue=key;speak(strikeCapture.status(t).cue);}
    if(strikeCapture.done){
      if(strikeCapture.result&&calibration){calibration={...calibration,strikeLevels:strikeCapture.result};detector=new MotionDetector(calibration,samples);toast('머리·바디 높이 보정 완료. 이번 카메라 배치에 적용됩니다.');speak('높이 보정 완료');}
      else toast(strikeCapture.error);
      strikeCapture=null;updateHud();
    }
  }
  if(calibrationCapture){
    if(t>=calibrationCapture.captureAt&&!calibrationAnnounced){calibrationAnnounced=true;speak('지금부터 촬영합니다. 잠시 멈춰 주세요');}
    calibrationCapture.update(t);
    if(calibrationCapture.done){
      calibration=calibrationCapture.result;calibrationError=calibrationCapture.error;
      if(calibration){detector=new MotionDetector(calibration,samples);if(frame)observation=observe(frame,calibration);toast('준비 자세 보정 완료. 라운드를 시작할 수 있어요.');speak('보정 완료. 라운드를 시작해 주세요');}
      else toast(calibrationError);
      calibrationCapture=null;$('calibrate').innerHTML=`${icon('target')} 준비 자세 보정`;updateReadiness();
    }
  }
  if(captureFrames&&t>=captureDeadline)void finalizeCapture();
  if(captureFrames&&t>=captureStart&&t<captureStart+100)$('capture-status').textContent=`지금 ${ACTION_NAMES[captureLabel]}을 한 번 수행하고 가드로 돌아오세요.`;
  if(roundStart&&roundStart.ready(t,observation)&&calibration){
    if(roundStart.kind==='start'){
      detector=new MotionDetector(calibration,samples);session=new TrainingSession(mode,settings,calibration,source,t,mode==='mitt'?protocol:'standard');lastEventCount=0;lastCue='';roundStart=null;speak('라운드 시작');
    }else if(session?.resume(t)){detector?.reset();roundStart=null;lastCue='';speak('계속합니다');}
    updateReadiness();
  }
  if(session&&!session.finished){session.tick(t);if(session.finished)void finishRound(true);}
  if(activePage==='train'){drawCamera($<HTMLCanvasElement>('pose-canvas'),frame,calibration,observation,settings.mirror,settings.skeleton,source==='demo',session&&!session.finished?session:null);drawArena($<HTMLCanvasElement>('arena-canvas'),session&&!session.finished?session:null,t,mode);}
  $<HTMLVideoElement>('camera-video').style.transform=settings.mirror?'scaleX(-1)':'none';
  if(t-lastHud>120){lastHud=t;updateHud();}
  requestAnimationFrame(loop);
}
void Promise.all([listSamples(),listSessions()]).then(([s,r])=>{samples=s;records=r;renderSamples();camp.refresh(records);}).catch(()=>toast('브라우저 기록 저장소를 열지 못했습니다. 결과 내보내기를 사용해 주세요.'));
void loadDataset();updateReadiness();requestAnimationFrame(loop);
if(import.meta.env.PROD&&'serviceWorker'in navigator)void navigator.serviceWorker.register('/sw.js').catch(()=>{/* Online training works even when offline caching is unavailable. */});
