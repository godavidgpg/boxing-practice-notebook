import type {Calibration,Mode,Observation,Stance} from './types.ts';

// Clicking Start must not depend on the pose that is disturbed by reaching for the mouse.
export function canRequestRound(live:boolean,calibration:Calibration|null,mode:Mode,stance:Stance,busy:boolean){
  return live&&!!calibration&&calibration.stance===stance&&(mode!=='steps'||calibration.feetVisible)&&!busy;
}
export class RoundStart {
  readonly readyAt:number;
  constructor(now:number,readonly kind:'start'|'resume',private mode:Mode){this.readyAt=now+5000;}
  remaining(now:number){return Math.max(0,Math.ceil((this.readyAt-now)/1000));}
  ready(now:number,observation:Observation|null){
    return now>=this.readyAt&&!!observation?.valid&&now-observation.t>=0&&now-observation.t<=300&&(this.mode!=='steps'||observation.feetValid);
  }
}
