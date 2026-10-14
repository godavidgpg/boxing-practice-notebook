import type {SessionRecord,Settings,TrainingSample} from './types.ts';
import {validateSamples} from './templates.ts';
import type {WorkoutRecord} from './workout.ts';
import {upgradeDatabase} from './database-schema.ts';
export const DEFAULT_SETTINGS:Settings={stance:'orthodox',dominant:'right',mirror:true,difficulty:1,duration:60,sound:true,skeleton:true,deviceId:'',guardCoach:true};
const SETTINGS='dorm-box.settings.v1';
export function loadSettings():Settings {
  try{const s=JSON.parse(localStorage.getItem(SETTINGS)||'{}');return {...DEFAULT_SETTINGS,...s,stance:['orthodox','southpaw'].includes(s.stance)?s.stance:DEFAULT_SETTINGS.stance,dominant:s.dominant==='left'?'left':'right',duration:[30,60,120,180].includes(s.duration)?s.duration:60,difficulty:[1,2,3].includes(s.difficulty)?s.difficulty:1};}catch{return DEFAULT_SETTINGS;}
}
export function saveSettings(s:Settings){localStorage.setItem(SETTINGS,JSON.stringify(s));}
let database:Promise<IDBDatabase>|null=null;
function db(){
  if(!database)database=new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('dorm-box',2);
    request.onupgradeneeded=()=>upgradeDatabase(request.result);
    request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();database=null;};resolve(request.result);};request.onerror=()=>{database=null;reject(request.error);};
    request.onblocked=()=>{database=null;reject(new Error('다른 탭의 DORM / BOX를 닫고 다시 열어 주세요. 기존 기록은 보존됩니다.'));};
  });return database;
}
async function request<T>(store:string,mode:IDBTransactionMode,operation:(s:IDBObjectStore)=>IDBRequest):Promise<T>{
  const d=await db();return new Promise<T>((resolve,reject)=>{
    const tx=d.transaction(store,mode),r=operation(tx.objectStore(store));let result:T;
    r.onsuccess=()=>{result=r.result as T;};tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error('저장 작업이 중단됐습니다.'));
  });
}
export const saveSession=(s:SessionRecord)=>request<void>('sessions','readwrite',store=>store.put(s));
export const listSessions=()=>request<SessionRecord[]>('sessions','readonly',store=>store.getAll()).then(a=>a.sort((x,y)=>y.startedAt.localeCompare(x.startedAt)));
export const deleteSession=(id:string)=>request<void>('sessions','readwrite',store=>store.delete(id));
export const saveWorkout=(s:WorkoutRecord)=>request<void>('workouts','readwrite',store=>store.put(s));
export const listWorkouts=()=>request<WorkoutRecord[]>('workouts','readonly',store=>store.getAll()).then(a=>a.sort((x,y)=>y.startedAt.localeCompare(x.startedAt)));
export const listSamples=()=>request<TrainingSample[]>('samples','readonly',store=>store.getAll());
export const saveSample=(s:TrainingSample)=>request<void>('samples','readwrite',store=>store.put(validateSamples([s])[0]));
export const deleteSample=(id:string)=>request<void>('samples','readwrite',store=>store.delete(id));
export async function importSamples(value:unknown){
  const samples=validateSamples(value),d=await db();
  await new Promise<void>((resolve,reject)=>{const tx=d.transaction('samples','readwrite');for(const sample of samples)tx.objectStore('samples').put(sample);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});return samples.length;
}
export function downloadJson(filename:string,value:unknown){
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
