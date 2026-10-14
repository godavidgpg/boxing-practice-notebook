import type {Action,Motion,Point,PoseFrame,Stance} from './types.ts';
export class DemoInput {
  guard=false;private movements=new Map<Action,number>();private pending:Motion[]=[];
  constructor(private stance:()=>Stance){}
  act(action:Action,t:number){
    this.movements.set(action,t+550);
    const lead=['jab','body-jab','lead-hook'].includes(action),punch=['jab','cross','body-jab','body-cross','lead-hook','rear-hook'].includes(action);
    this.pending.push({id:crypto.randomUUID(),t,action,hand:punch?(lead===(this.stance()==='orthodox')?'left':'right'):undefined,level:action.startsWith('body')?'body':'head',extent:1.1,confidence:1,guardKept:this.guard,sequence:[],source:'rules'});
  }
  frame(t:number):PoseFrame{
    const p:Point[]=Array.from({length:33},()=>({x:.5,y:.45,z:0,visibility:1}));
    const set=(i:number,x:number,y:number,z=0)=>{p[i]={x,y,z,visibility:1};};
    set(0,.5,.25,-.08);set(2,.48,.235,-.08);set(5,.52,.235,-.08);set(7,.465,.25,-.04);set(8,.535,.25,-.04);
    set(11,.43,.39);set(12,.57,.39);set(13,.38,.48);set(14,.62,.48);
    set(15,.445,this.guard?.285:.56,-.1);set(16,.555,this.guard?.285:.56,-.1);
    set(23,.46,.62);set(24,.54,.62);set(25,.445,.77);set(26,.555,.77);
    set(27,.435,.91);set(28,.565,.91);set(29,.43,.925);set(30,.57,.925);set(31,.41,.94);set(32,.59,.94);
    for(const [action,end]of this.movements){
      if(t>end){this.movements.delete(action);continue;}
      if(action.startsWith('slip')){const dx=action==='slip-left'?.085:-.085;for(const i of [0,2,5,7,8,11,12,13,14,15,16])p[i].x+=dx;}
      if(action==='duck')for(const i of [0,2,5,7,8,11,12,13,14,15,16])p[i].y+=.15;
      if(action.startsWith('step')){const dx=action==='step-left'?.1:action==='step-right'?-.1:0,dy=action==='step-forward'?.085:action==='step-back'?-.085:0;for(const point of p){point.x+=dx;point.y+=dy;}}
      if(['jab','cross','body-jab','body-cross','lead-hook','rear-hook'].includes(action)){
        const lead=['jab','body-jab','lead-hook'].includes(action),i=lead===(this.stance()==='orthodox')?15:16;
        set(i,.5,action.startsWith('body')?.5:.27,-.35);set(i-2,i===15?.46:.54,.37,-.15);
      }
    }
    return {t,points:p,aspect:16/9,latency:0};
  }
  drain(){const motions=this.pending;this.pending=[];return motions;}
  reset(){this.movements.clear();this.pending=[];this.guard=false;}
}
