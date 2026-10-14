import type {TrainingSession} from './session.ts';
import {clamp} from './geometry.ts';
import {ACTION_NAMES,OUTCOME_NAMES} from './types.ts';

const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const stages=new WeakMap<HTMLCanvasElement,{mode:string;entered:number}>();
const ink='#32382c',orange='#e9784c';
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
function line(c:CanvasRenderingContext2D,x:number,y:number,ex:number,ey:number,width:number,color:string){c.lineCap='round';c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(ex,ey);c.stroke();}
function label(c:CanvasRenderingContext2D,text:string,x:number,y:number,color='#737a66',size=12){c.fillStyle=color;c.font=`500 ${size}px "Malgun Gothic",system-ui`;c.textAlign='center';c.fillText(text,x,y);}

function pad(c:CanvasRenderingContext2D,x:number,y:number,angle:number,active:boolean,kick:number){
  c.save();c.translate(x,y-kick*13);c.rotate(angle+kick*.06);c.scale(1-kick*.06,1-kick*.1);
  const leather=c.createLinearGradient(-46,-60,40,65);leather.addColorStop(0,active?'#ffb184':'#646a56');leather.addColorStop(.45,active?'#e77549':'#424b37');leather.addColorStop(1,active?'#bb4828':'#2d3527');
  c.shadowColor='#514e3928';c.shadowBlur=18;c.shadowOffsetY=16;c.fillStyle='#293023';c.beginPath();c.roundRect(-29,45,58,40,13);c.fill();c.shadowColor='transparent';
  c.fillStyle=leather;c.beginPath();c.ellipse(0,0,58,76,0,0,Math.PI*2);c.fill();
  c.strokeStyle=active?'#af4b2a':'#273023';c.lineWidth=5;c.stroke();c.strokeStyle=active?'#ffc099':'#929a7f';c.lineWidth=1.2;c.setLineDash([2,4]);c.beginPath();c.ellipse(0,0,50,66,0,0,Math.PI*2);c.stroke();c.setLineDash([]);
  c.strokeStyle=active?'#ffedd9':'#e5e9d9';c.lineWidth=2.5;c.beginPath();c.arc(0,0,25,0,Math.PI*2);c.stroke();line(c,-8,0,8,0,2,c.strokeStyle);line(c,0,-8,0,8,2,c.strokeStyle);
  c.strokeStyle=active?'#ffd5b7':'#a5af93';c.lineWidth=4;c.lineCap='round';c.beginPath();c.ellipse(-4,-8,39,52,-.1,3.7,4.8);c.stroke();
  line(c,-18,66,18,66,3,'#f5ead1');c.restore();
}
function glove(c:CanvasRenderingContext2D,x:number,y:number,scale:number,angle:number){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);
  const g=c.createLinearGradient(-30,-40,30,35);g.addColorStop(0,'#ffb283');g.addColorStop(.6,orange);g.addColorStop(1,'#bc4c2b');
  c.fillStyle='#30382b';c.beginPath();c.roundRect(-22,17,44,27,8);c.fill();
  c.fillStyle=g;c.beginPath();c.moveTo(-27,17);c.bezierCurveTo(-47,-11,-26,-42,-3,-43);c.bezierCurveTo(27,-47,39,-24,34,1);c.lineTo(30,19);c.bezierCurveTo(18,33,-8,34,-20,22);c.bezierCurveTo(-35,28,-43,13,-33,1);c.fill();
  c.strokeStyle='#ffc9a2';c.lineWidth=4;c.lineCap='round';c.beginPath();c.moveTo(-14,-29);c.quadraticCurveTo(7,-39,23,-20);c.stroke();line(c,-15,31,15,31,3,'#fff1dd');c.restore();
}
function shoe(c:CanvasRenderingContext2D,x:number,y:number,angle:number,active:boolean){
  c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=active?'#82966d':'#c5ccb7';c.beginPath();c.moveTo(-25,28);c.quadraticCurveTo(-32,-23,-15,-52);c.quadraticCurveTo(8,-73,26,-47);c.lineTo(33,23);c.quadraticCurveTo(0,47,-25,28);c.fill();c.strokeStyle=active?'#586949':'#9da78a';c.lineWidth=4;c.stroke();
  for(let i=0;i<3;i++)line(c,-12,-25+i*13,16,-25+i*13,3,'#f8f6e9');c.fillStyle='#f8f6e9';c.beginPath();c.roundRect(-17,13,36,12,5);c.fill();c.restore();
}

export function renderArena(canvas:HTMLCanvasElement,c:CanvasRenderingContext2D,w:number,h:number,session:TrainingSession|null,time:number,mode:string){
  if(!w||!h)return;
  let stage=stages.get(canvas);if(!stage||stage.mode!==mode){stage={mode,entered:time};stages.set(canvas,stage);}
  const reduce=reducedMotion.matches,t=reduce?0:session?session.elapsed:time;
  const entrance=reduce?1:1-Math.pow(1-clamp((time-stage.entered)/440),3);
  c.fillStyle=mode==='steps'?'#eef1e5':mode==='duel'?'#f0efeb':'#f4efdf';c.fillRect(0,0,w,h);
  const size=Math.min(w/480,h/450);c.save();c.translate(w/2,h/2);c.scale(size,size);
  c.strokeStyle=mode==='steps'?'#d8dfca':'#e2decd';c.lineWidth=1;
  c.beginPath();c.ellipse(0,142,183,47,0,0,Math.PI*2);c.stroke();c.beginPath();c.ellipse(0,142,150,33,0,0,Math.PI*2);c.stroke();
  // One stationary graphic keeps the active target easy to read from a distance.
  c.globalAlpha=.55;c.strokeStyle='#d2cfbf';c.setLineDash([3,6]);line(c,0,-150,0,178,1,'#d2cfbf');c.setLineDash([]);c.globalAlpha=1;
  const last=session?.record.events.findLast(e=>e.actor!=='drill');
  const age=last?session!.elapsed-last.t:Infinity,success=last?.actor==='user'&&(last.outcome==='success'||last.outcome==='hit');
  const impulse=reduce?0:success&&age<480?Math.sin(clamp(age/480)*Math.PI)*Math.exp(-age/220):0;
  c.globalAlpha=entrance;c.translate(0,(1-entrance)*14);
  if(mode==='mitt'&&!session?.attack){
    const action=session?.drill?.action??'jab',body=action.startsWith('body'),hook=action.includes('hook');
    const breathing=Math.sin(t/750)*3,baseY=body?39:-23;
    const rear=action==='cross'||action==='rear-hook'||action==='body-cross';
    ellipse(c,0,139,105,15,'#bcb49330');
    pad(c,-83+(hook?15:0),baseY+breathing,-.23,!session||!rear,impulse);
    pad(c,83+(hook?15:0),baseY-breathing,.23,rear,impulse*.7);
    label(c,session?ACTION_NAMES[action]:'READY WHEN YOU ARE',0,185,'#72755e',session?16:11);
  }else if(mode==='steps'){
    const action=session?.drill?.action,go=!!session&&!session.drill?.resolved;
    const pulse=reduce?0:Math.sin(t/280)*5;
    const dx=go?(action==='step-left'?-22:action==='step-right'?22:0):0,dy=go?(action==='step-forward'?-24:action==='step-back'?24:0):0;
    ellipse(c,0,85,108,22,'#6e855214');
    shoe(c,-56+dx,-2+dy-pulse,-.14,true);shoe(c,55+dx,26+dy+pulse,.15,false);
    const arrows:Record<string,string>={'step-left':'←','step-right':'→','step-forward':'↑','step-back':'↓'};
    label(c,action?arrows[action]:'↔',0,-113,'#687d51',40);
    label(c,action?ACTION_NAMES[action]:'FIND YOUR RHYTHM',0,185,'#647455',action?16:11);
  }else{
    const attack=session?.attack,phase=attack?clamp((session!.elapsed-attack.release)/(attack.impact-attack.release)):0;
    const state=session?.opponentState??'open';
    const sway=reduce?0:state==='evade'?Math.sin(t/130)*45:Math.sin(t/620)*4;
    ellipse(c,sway,145,89,14,'#92978122');c.save();c.translate(sway+impulse*8,Math.sin(t/650)*2);
    line(c,-24,62,-48,133,26,ink);line(c,25,62,52,133,26,ink);line(c,-48,137,-67,141,19,'#4d5840');line(c,52,137,74,141,19,'#4d5840');
    const torso=c.createLinearGradient(-52,-90,50,70);torso.addColorStop(0,'#aebb96');torso.addColorStop(1,'#6b7e53');
    c.fillStyle=torso;c.beginPath();c.moveTo(-36,-87);c.quadraticCurveTo(-68,-81,-51,-4);c.lineTo(-43,63);c.quadraticCurveTo(0,81,44,63);c.lineTo(51,-4);c.quadraticCurveTo(68,-81,35,-87);c.closePath();c.fill();
    c.fillStyle='#353e2c';c.beginPath();c.roundRect(-45,44,91,33,8);c.fill();line(c,-43,47,43,47,6,'#f7f1dd');
    c.fillStyle='#f6f0df';c.font='700 26px Arial';c.textAlign='center';c.fillText('01',0,-4);
    line(c,0,-83,0,-104,20,'#c7c7b1');
    const helmet=c.createLinearGradient(-27,-151,30,-85);helmet.addColorStop(0,'#fffdf2');helmet.addColorStop(1,'#d4d5c6');c.fillStyle=helmet;c.beginPath();c.roundRect(-34,-162,68,72,[28,28,23,23]);c.fill();
    c.fillStyle='#424b37';c.beginPath();c.roundRect(-25,-139,50,22,10);c.fill();line(c,-14,-129,-7,-129,3,'#e0e7c8');line(c,8,-129,15,-129,3,'#e0e7c8');
    const guardY=state==='guard-body'?18:state==='guard-head'?-122:-79;
    for(const sign of [-1,1]){
      const throwing=attack&&(attack.side==='left'?1:-1)===sign;
      const gx=throwing?sign*(65-phase*37):sign*62;
      const gy=throwing?(attack.level==='body'?12:-83)+phase*28:guardY;
      line(c,sign*44,-66,sign*78,-10,23,'#a9b592');line(c,sign*78,-10,gx,gy,20,'#a9b592');
      glove(c,gx,gy,throwing?1+phase*.7:1,sign*(throwing?.12:.2));
    }
    c.restore();label(c,attack?'GUARD UP':mode==='mitt'?'YOUR CORNER COACH':'READ. REACT. RETURN.',0,185,attack?'#ab482b':'#67725a',11);
  }
  c.restore();
  if(last&&age>=0&&age<850){
    c.save();const fade=reduce?1:Math.min(1,(850-age)/180);c.globalAlpha=fade;
    const text=OUTCOME_NAMES[last.outcome],positive=success||last.actor==='opponent'&&(last.outcome==='blocked'||last.outcome==='evaded');
    c.font='600 12px "Malgun Gothic",system-ui';const width=c.measureText(text).width+28;
    const x=(w-width)/2,y=h*.17-(reduce?0:clamp(age/600)*5);
    c.fillStyle=positive?'#48603c':last.outcome==='unknown'?'#6c705f':'#a8472d';c.beginPath();c.roundRect(x,y,width,28,14);c.fill();c.fillStyle='#fffefa';c.textAlign='center';c.fillText(text,w/2,y+19);c.restore();
  }
}
