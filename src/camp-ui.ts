import './camp.css';
import {ACTION_NAMES,OUTCOME_NAMES} from './types.ts';
import type {Action,SessionRecord} from './types.ts';
import {analyzeRound,personalBaseline,PROTOCOL_NAMES,roundLoad,weekLoad} from './camp.ts';
export const CAMP_PRESETS=[
  {id:'choice',name:'보고, 선택하고, 반응.',tag:'01 / READ & REACT',body:'잽·크로스·바디 중 랜덤 지시. 외운 순서가 아니라 보이는 신호에 반응하세요.',focus:'동작별 지시 응답 시간',mode:'mitt',protocol:'choice'},
  {id:'precision',name:'같은 높이, 같은 가드.',tag:'02 / HIT & RESET',body:'머리와 바디를 번갈아 정확히. 좁아진 목표 높이에 맞추고 손을 가드로 복귀하세요.',focus:'주먹 궤적 · 가드 복귀',mode:'mitt',protocol:'precision'},
  {id:'defense',name:'읽고, 피하고, 돌려주기.',tag:'03 / DEFEND & RETURN',body:'가상 상대의 공격 경로를 읽으세요. 상체만 보이면 머리 공격으로 방어를 연습합니다.',focus:'유효 위협에 대한 방어 결과',mode:'duel',protocol:'standard'},
] as const;
export type CampPreset=typeof CAMP_PRESETS[number];
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const ms=(v:number|null)=>v===null?'표본 부족':`${v} ms`;
const sourceLinks=`<ul><li><a href="https://www.ufc.com/news/senaptec-partners-ufc-performance-institute-make-visual-sensory-tech-available-mma-athletes" target="_blank" rel="noopener noreferrer">UFC · Senaptec 시각·반응·판단 훈련 (2024)</a></li><li><a href="https://www.ufcespanol.com/news/ufc-performance-institute-anchors-new-ufc-campus" target="_blank" rel="noopener noreferrer">UFC · 카메라 분석, 모션 캡처와 힘판 (2017)</a></li><li><a href="https://www.ufc.com/news/ufc-and-sports-wellbeing-analytics-announce-collaboration-enhance-fighter-safety-combat-sports" target="_blank" rel="noopener noreferrer">UFC · PROTECHT 심박·충격 모니터링 (2025)</a></li><li><a href="https://pubmed.ncbi.nlm.nih.gov/11708692/" target="_blank" rel="noopener noreferrer">Foster 등 · 주관적 운동 강도 기록 연구 (2001)</a></li></ul>`;
function orbit(){return `<svg class="camp-orbit" viewBox="0 0 260 220" aria-hidden="true"><circle cx="130" cy="110" r="90" fill="none" stroke="currentColor" opacity=".18"/><circle cx="130" cy="110" r="64" fill="none" stroke="currentColor" opacity=".3"/><path d="M24 110h212M130 4v212" stroke="currentColor" opacity=".2"/><g class="camp-orbit-spin"><circle cx="130" cy="20" r="10" fill="#bd5034"/><circle cx="130" cy="200" r="6" fill="#798667"/></g><circle cx="130" cy="110" r="36" fill="#e6ebda"/><path d="m112 112 13 13 24-29" fill="none" stroke="currentColor" stroke-width="5"/></svg>`;}
export function mountCamp(root:HTMLElement,launch:(preset:CampPreset)=>void){
  root.innerHTML=`<div class="camp-hero"><div><p class="eyebrow">THE ROOM-SIZED PERFORMANCE LAB</p><h1>감각을 깨우고.<br><span>내 기준을 넘어서.</span></h1><p>프로 캠프의 측정 → 훈련 → 피드백 흐름을 내 방으로.<br>오늘은 빠르게 치기보다, 정확히 보고 돌아오는 연습.</p><div class="camp-tags"><span>상체 카메라</span><span>60초 × 3개 선택 라운드</span><span>개인 기록 비교</span></div></div>${orbit()}</div>
  <div class="camp-prep surface"><div><p class="tiny-label">BEFORE YOU BEGIN</p><h2>오늘의 페이스를 정하세요.</h2><p>가볍게 몸을 풀고, 카메라를 같은 위치에 고정하세요. 라운드 사이에는 충분히 쉬세요.</p></div><label for="camp-pace">오늘의 컨디션<select id="camp-pace"><option value="normal">평소와 비슷해요 · 60초</option><option value="easy">가볍게 움직일래요 · 30초</option></select><small>직접 선택하는 훈련량이며 회복 상태 진단이 아닙니다.</small></label></div>
  <div class="camp-cards">${CAMP_PRESETS.map((p,i)=>`<article class="camp-card"><p class="tiny-label">${p.tag}</p><div class="camp-card-mark" aria-hidden="true">${['↗','◎','↔'][i]}</div><h2>${p.name}</h2><p>${p.body}</p><div class="camp-focus">분석 포인트<strong>${p.focus}</strong></div><button class="button primary full" data-camp="${p.id}">이 라운드 준비하기 <span aria-hidden="true">↗</span></button></article>`).join('')}</div>
  <div id="camp-history"></div>
  <details class="camp-evidence surface"><summary>실제 UFC 시스템에서 가져온 원리</summary><p>UFC PI의 Senaptec은 시각·인지·눈과 손의 협응을 평가합니다. 이 앱은 그 원리를 참고한 랜덤 동작 지시를 제공합니다. 표시 시간에는 카메라 프레임 간격·추론·동작 수행이 포함되며, 장비에서 측정하는 순수 반응 시간과 다릅니다.</p><p>영상 분석과 개인별 반복 측정을 참고해 주먹의 2D 궤적, 관측 품질, 같은 조건의 과거 기록을 보여 줍니다. 힘판·충격 마우스가드가 필요한 타격력, 체중 분배, 심박, 뇌진탕은 측정하지 않습니다. UFC 제휴·인증 프로그램이 아니며 캠프 전체를 재현하지 않습니다.</p>${sourceLinks}</details>`;
  root.querySelectorAll<HTMLButtonElement>('[data-camp]').forEach(b=>b.onclick=()=>launch(CAMP_PRESETS.find(p=>p.id===b.dataset.camp)!));
  return {
    duration:()=>root.querySelector<HTMLSelectElement>('#camp-pace')!.value==='easy'?30:60,
    refresh:(records:SessionRecord[])=>{
      const load=weekLoad(records),recent=records.filter(r=>r.protocol&&r.source==='camera').slice(0,6);
      root.querySelector('#camp-history')!.innerHTML=`<div class="camp-history-head"><div><p class="tiny-label">YOUR OWN BENCHMARK</p><h2>비교 대상은, 지난번의 나.</h2></div><p>최근 7일 복싱 부하 <strong>${load.total} AU</strong><br>강도 입력 ${load.reported}/${load.rounds}라운드 · 카메라 기록만</p></div>${recent.length?`<div class="camp-recent">${recent.map(r=>`<button class="camp-record" data-report="${esc(r.id)}"><span>${new Date(r.startedAt).toLocaleDateString('ko-KR')} · ${PROTOCOL_NAMES[r.protocol??'standard']}</span><strong>${ms(analyzeRound(r).response)}</strong><small>지시→올바른 동작 인식 · 관측 ${Math.round(analyzeRound(r).quality*100)}% · 평가 열기 ↗</small></button>`).join('')}</div>`:'<div class="camp-empty"><strong>첫 카메라 라운드부터 기준선을 만듭니다.</strong><p>같은 훈련·스탠스·난이도·시간으로 반복하세요. 비교할 각 동작에 3개 이상의 표본이 있는 과거 라운드 3개부터 변화량을 보여 줍니다. 체험 기록은 기준선에서 제외합니다.</p></div>'}`;
    },
  };
}
function trajectory(trace:{x:number;y:number;t:number}[]){
  const points=trace.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)).slice(0,32);
  if(points.length<2)return '<p>저장된 연속 궤적이 없습니다.</p>';
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y),xmin=Math.min(...xs),ymin=Math.min(...ys),scale=160/Math.max(.5,Math.max(...xs)-xmin,Math.max(...ys)-ymin);
  const xy=(p:typeof points[number])=>[30+(p.x-xmin)*scale,30+(p.y-ymin)*scale];
  const first=xy(points[0]),last=xy(points[points.length-1]);
  return `<svg class="camp-trace" viewBox="0 0 230 225" role="img" aria-label="펀치 감지 시작부터 인식 시점까지의 2D 주먹 궤적. S는 시작, E는 끝."><path d="M20 20v180h190" fill="none" stroke="#d8dcce"/><polyline points="${points.map(p=>xy(p).join(',')).join(' ')}" fill="none" stroke="#b3472d" stroke-width="3"/>${points.map(p=>{const [x,y]=xy(p);return `<circle cx="${x}" cy="${y}" r="2.5" fill="#728263"/>`;}).join('')}<text x="${first[0]-12}" y="${first[1]+14}">S</text><text x="${last[0]+6}" y="${last[1]+5}">E</text></svg><p>각 점 = 관측 프레임 · ${points.length}개 · 약 ${Math.round(points[points.length-1].t-points[0].t)}ms<br>화면 좌표의 평면 궤적. 깊이·타격력·완전한 복귀 경로를 나타내지 않습니다.</p>`;
}
export function appendCampReport(host:HTMLElement,r:SessionRecord,history:SessionRecord[],save:(next:SessionRecord)=>Promise<void>){
  const a=analyzeRound(r),base=personalBaseline(r,history),section=document.createElement('section');section.className='camp-analysis';
  const bins=r.analysis?.bins??[];
  section.innerHTML=`<p class="eyebrow">YOUR CORNER / PERFORMANCE REVIEW</p><h3>무엇이 달라졌을까.</h3><p>${PROTOCOL_NAMES[r.protocol??'standard']} · ${r.source==='demo'?'체험 입력 · 실제 동작 분석과 기준선에서 제외':'카메라 관측 기반'}</p>
  <div class="camp-metrics"><div><span>지시→올바른 동작 인식</span><strong>${ms(a.response)}</strong><small>중앙값 · 성공 표본 ${a.responseN}개</small></div><div><span>안정된 가드 복귀</span><strong>${ms(a.recovery)}</strong><small>연속 관측 ${a.recoveryN}/${a.punches}개 펀치</small></div><div><span>전반→후반 반대 손 가드</span><strong>${a.guardChange===null?'표본 부족':`${a.guardChange>0?'+':''}${a.guardChange}%p`}</strong><small>전반 ${a.first.guardN} / 후반 ${a.last.guardN}개 · 피로 진단 아님</small></div></div>
  <p class="camp-method">응답 시간은 순수 반사 신경이 아닙니다. 지시 후 동작 인식까지의 시간이며 카메라·추론 지연을 포함합니다. 이벤트 시점 프레임 간격 중앙값 ${ms(a.cadence)}. 각 지표는 3개 이상 표본부터 표시합니다.</p>
  <div class="camp-coach"><span>다음 한 가지</span><strong>${esc(a.advice)}</strong></div>
  <h4>동작별 개인 기준선</h4><p>현재와 같은 조건의 이전 라운드 최대 5개. 각 동작을 3회 이상 성공한 이전 라운드 3개부터 비교합니다. 카메라 위치는 직접 같게 유지해 주세요.</p>
  <div class="table-scroll"><table><thead><tr><th>동작</th><th>이번 / 표본</th><th>이전 중앙값</th><th>변화</th></tr></thead><tbody>${base.actions.map(x=>`<tr><th>${ACTION_NAMES[x.action]}</th><td>${ms(x.ms)} / ${x.n}</td><td>${ms(x.base)} (${x.rounds}라운드)</td><td>${x.delta===null?'—':`${x.delta>0?'+':''}${x.delta}ms`}</td></tr>`).join('')}</tbody></table></div>
  ${bins.length?`<h4>5초 구간별 관측 품질</h4><div class="camp-bins">${bins.map(b=>{const width=Math.max(1,Math.min(5000,r.duration-b.start));const pct=Math.min(100,Math.round(b.observedMs/width*100));return `<div><strong>${b.start/1000}s</strong><div class="camp-bin-track"><i style="height:${pct}%"></i></div><span>${pct}%</span><small>공백 ${b.gapCount}</small></div>`;}).join('')}</div><p>180ms를 넘는 프레임 공백은 연속 관측에서 제외합니다. 양손 가드 시간은 공격 중 손 뻗기까지 포함하므로 기술 점수로 사용하지 않습니다.</p>`:''}
  <details class="camp-review"><summary>프레임 궤적과 개별 판정 보기</summary><label>검토할 펀치<select class="camp-review-select"><option value="">펀치를 선택하세요</option>${r.events.filter(e=>e.hand).map(e=>`<option value="${esc(e.id)}">${(e.t/1000).toFixed(1)}초 · ${esc(ACTION_NAMES[e.action as Action]??e.action)} · ${OUTCOME_NAMES[e.outcome]}</option>`).join('')}</select></label><div class="camp-review-result" aria-live="polite">촬영 영상 없이 저장된 관절 궤적으로 확인합니다.</div></details>
  <form class="camp-effort"><h4>이번 라운드, 얼마나 힘들었나요?</h4><label>체감 강도 (RPE)<select name="rpe" required><option value="">선택하지 않음</option>${Array.from({length:11},(_,n)=>`<option value="${n}" ${r.effort?.rpe===n?'selected':''}>${n} · ${n===0?'휴식':n<=2?'쉬움':n<=4?'보통':n<=6?'힘듦':n<=9?'매우 힘듦':'최대 노력'}</option>`).join('')}</select></label><p>일시 정지를 제외한 라운드 시간(분) × 직접 입력한 RPE = 기록용 부하(AU). 세션 RPE 원리를 짧은 라운드에 적용한 값으로, 심박·회복·부상 위험 점수가 아닙니다.</p><button class="button secondary" type="submit">체감 강도 저장</button><output role="status">${roundLoad(r)===null?'미입력 · 부하 합계에서 제외':`${roundLoad(r)} AU 저장됨`}</output></form>`;
  section.querySelector<HTMLSelectElement>('.camp-review-select')!.onchange=e=>{
    const event=r.events.find(v=>v.id===(e.target as HTMLSelectElement).value),target=section.querySelector('.camp-review-result')!;
    target.innerHTML=event?`<p><strong>${esc(event.reason)}</strong></p>${event.trace?trajectory(event.trace):'<p>이 기록에는 궤적이 없습니다. 새 카메라 라운드에서 수집합니다.</p>'}<p>가드 복귀 ${event.guardRecoveryMs===undefined?'확인되지 않음':`${event.guardRecoveryMs}ms`} · ${event.hand==='left'?'왼손':'오른손'}</p>`:'펀치를 선택하세요.';
  };
  section.querySelector<HTMLFormElement>('form')!.onsubmit=async e=>{
    e.preventDefault();const input=section.querySelector<HTMLSelectElement>('[name=rpe]')!,button=section.querySelector<HTMLButtonElement>('[type=submit]')!,output=section.querySelector('output')!;
    if(input.value==='')return;const value=Number(input.value);if(!Number.isInteger(value)||value<0||value>10)return;
    const next={...r,effort:{rpe:value,recordedAt:new Date().toISOString()}};button.disabled=true;
    try{await save(next);r.effort=next.effort;output.textContent=`${roundLoad(next)} AU 저장됨`;}catch{output.textContent='저장하지 못했습니다. 선택값을 유지했어요. 다시 저장해 주세요.';}finally{button.disabled=false;}
  };
  host.append(section);
}
