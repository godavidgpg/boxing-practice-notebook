export type Stance = 'orthodox' | 'southpaw';
export type TrackingRegion = 'upper' | 'full';
export type Mode = 'mitt' | 'steps' | 'duel';
export type Level = 'head' | 'body';
export type Hand = 'left' | 'right';
export type Action = 'jab' | 'cross' | 'lead-hook' | 'rear-hook' | 'body-jab' | 'body-cross' | 'slip-left' | 'slip-right' | 'duck' | 'step-left' | 'step-right' | 'step-forward' | 'step-back';
export type Outcome = 'hit' | 'blocked' | 'evaded' | 'miss' | 'unknown' | 'success' | 'failed';
export interface Point { x: number; y: number; z: number; visibility: number }
export interface Vec { x: number; y: number }
export interface PoseFrame { t: number; points: Point[]; aspect: number; latency: number }
export interface Calibration {
  strikeLevels?: {headY:number;bodyY:number};
  trackingRegion?: TrackingRegion;
  torsoShoulderRatio?: number;
  version: 1; createdAt: string; stance: Stance; aspect: number; scale: number;
  head: Vec; hip: Vec; feet: [Vec, Vec]; footWidth: number; footSign: number;
  shoulderY: number; bodyY: number; guard: [Point, Point]; feetVisible: boolean;
}
export interface Observation {
  bodyTracked?: boolean;
  t: number; valid: boolean; feetValid: boolean; quality: number; reason: string;
  head: Vec; body: Vec; shoulders: [Point, Point]; elbows: [Point, Point]; wrists: [Point, Point];
  ankles: [Vec, Vec]; hip: Vec; headRadius: Vec; bodyRadius: Vec; guarded: [boolean, boolean];
  footCrossed: boolean; footWidth: number; latency: number;
}
export interface Motion {
  trace?: {t:number;x:number;y:number}[];
  strikePoint?: Vec;
  uncertainty?: string;
  id: string; t: number; action: Action; hand?: Hand; level: Level;
  extent: number; confidence: number; guardKept: boolean; sequence: number[][];
  source: 'rules' | 'personal';
}
export interface TrainingSample {
  trackingRegion?: TrackingRegion;
  id: string; label: Action; sourceGroup: string; stance: Stance;
  sequence: number[][]; createdAt: string;
}
export interface Attack {
  id: string; kind: 'straight' | 'hook'; level: Level; side: Hand;
  release: number; impact: number; end: number; anchor: Vec; threatened: boolean;
  released: boolean; samples: { t: number; valid: boolean; collision: boolean; guard: boolean }[];
}
export interface Drill { action: Action; issued: number; due: number; resolved: boolean; id: string }
export interface Event {
  trace?: {t:number;x:number;y:number}[];
  hand?: Hand;
  expectedAction?: Action;
  frameIntervalMs?: number;
  id: string; t: number; actor: 'user' | 'opponent' | 'drill'; action: string;
  outcome: Outcome; reason: string; reaction?: number; guardKept?: boolean; source?: string;
  guardRecoveryMs?: number; stepMetrics?: {footWidth:number;headSway:number;footCrossed:boolean};
}
export interface SessionRecord {
  protocol?: 'standard'|'choice'|'precision';
  effort?: {rpe:number;recordedAt:string};
  analysis?: {version:1;bins:{start:number;observedMs:number;guardMs:number;frames:number;gapCount:number}[]};
  schemaVersion: 1; rulesVersion: string; id: string; mode: Mode; stance: Stance;
  source: 'camera' | 'demo'; difficulty: number; startedAt: string; duration: number;
  observedMs: number; events: Event[]; calibration: Calibration; completed: boolean;
}
export interface Settings { facingMode?:'user'|'environment'; stance: Stance; dominant: Hand; mirror: boolean; difficulty: number; duration: number; sound: boolean; skeleton: boolean; deviceId: string; guardCoach: boolean }
export const ACTION_NAMES: Record<Action, string> = {
  jab: '잽', cross: '크로스', 'lead-hook': '앞손 훅', 'rear-hook': '뒷손 훅',
  'body-jab': '바디 잽', 'body-cross': '바디 크로스', 'slip-left': '왼쪽 슬립',
  'slip-right': '오른쪽 슬립', duck: '덕 · 낮추기', 'step-left': '왼쪽 스텝',
  'step-right': '오른쪽 스텝', 'step-forward': '앞으로 스텝', 'step-back': '뒤로 스텝',
};
export const OUTCOME_NAMES: Record<Outcome, string> = {hit:'명중',blocked:'가드',evaded:'회피',miss:'헛침',unknown:'판정 불가',success:'성공',failed:'다시 연습'};
