import type { Action, TrainingSample } from './types.ts';
const LABELS:Action[]=['jab','cross','lead-hook','rear-hook','body-jab','body-cross','slip-left','slip-right','duck'];
export function resample(sequence: number[][], count=20): number[][] {
  if(!sequence.length) return [];
  return Array.from({length:count},(_,i)=>{const u=i*(sequence.length-1)/(count-1),lo=Math.floor(u),hi=Math.min(sequence.length-1,lo+1),f=u-lo;return sequence[lo].map((n,j)=>n*(1-f)+sequence[hi][j]*f);});
}
export function dtw(a:number[][],b:number[][]):number {
  if(!a.length||!b.length||a[0].length!==b[0].length) return Infinity;
  let previous=new Array(b.length+1).fill(Infinity); previous[0]=0;
  for(let i=1;i<=a.length;i++){
    const current=new Array(b.length+1).fill(Infinity);
    for(let j=1;j<=b.length;j++){
      const cost=Math.sqrt(a[i-1].reduce((sum,n,k)=>sum+(n-b[j-1][k])**2,0)/a[i-1].length);
      current[j]=cost+Math.min(current[j-1],previous[j],previous[j-1]);
    } previous=current;
  } return previous[b.length]/Math.max(a.length,b.length);
}
export function classify(sequence:number[][],samples:TrainingSample[],allowed:Action[]=LABELS): {label:Action;distance:number;margin:number}|null {
  if(sequence.length<5) return null;
  const byLabel=new Map<Action,number>();
  for(const s of samples.filter(s=>allowed.includes(s.label))){const d=dtw(resample(sequence),resample(s.sequence));if(d<(byLabel.get(s.label)??Infinity))byLabel.set(s.label,d);}
  const sorted=[...byLabel].sort((a,b)=>a[1]-b[1]);
  if(!sorted.length) return null;
  return {label:sorted[0][0],distance:sorted[0][1],margin:sorted.length>1?sorted[1][1]-sorted[0][1]:0};
}
export function validateSamples(value:unknown):TrainingSample[] {
  if(!Array.isArray(value)||value.length>1000)throw new Error('최대 1,000개 동작 샘플 배열이 필요합니다.');
  return value.map((v:unknown)=>{
    const s=v as TrainingSample;
    if(!s||typeof s.id!=='string'||typeof s.sourceGroup!=='string'||!s.sourceGroup||!LABELS.includes(s.label)||!['orthodox','southpaw'].includes(s.stance)||!Array.isArray(s.sequence)||s.sequence.length<5||s.sequence.length>300||s.sequence.some(row=>!Array.isArray(row)||row.length!==27||row.some(n=>!Number.isFinite(n)||Math.abs(n)>30)))throw new Error('동작 샘플 형식이 맞지 않습니다. 27차원 관절 특징과 sourceGroup을 확인해 주세요.');
    if(s.trackingRegion!==undefined&&!['upper','full'].includes(s.trackingRegion))throw new Error('동작 샘플의 촬영 범위가 올바르지 않습니다.');
    return {id:s.id,label:s.label,sourceGroup:s.sourceGroup,stance:s.stance,trackingRegion:s.trackingRegion??'full',sequence:s.sequence,createdAt:typeof s.createdAt==='string'?s.createdAt:new Date().toISOString()};
  });
}
export function evaluateSamples(samples:TrainingSample[]) {
  const groups=[...new Set(samples.map(s=>s.sourceGroup))];
  if(groups.length<2)throw new Error('서로 다른 촬영 그룹이 2개 이상 필요합니다. 같은 촬영을 학습과 평가로 나누지 않습니다.');
  const confusion:Record<string,Record<string,number>>={};let correct=0,total=0,unknown=0;
  for(const group of groups){
    const train=samples.filter(s=>s.sourceGroup!==group);
    for(const s of samples.filter(s=>s.sourceGroup===group)){
      const result=classify(s.sequence,train.filter(candidate=>(candidate.trackingRegion??'full')===(s.trackingRegion??'full')));
      const predicted=result&&result.distance<.55&&result.margin>.025?result.label:'unknown';
      confusion[s.label]??={};confusion[s.label][predicted]=(confusion[s.label][predicted]??0)+1;
      total++;if(predicted===s.label)correct++;if(predicted==='unknown')unknown++;
    }
  }
  return {method:'leave-source-group-out',groups:groups.length,total,correct,unknown,accuracy:correct/total,confusion};
}
