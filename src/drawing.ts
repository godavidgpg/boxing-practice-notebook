import type {Calibration,Observation,PoseFrame} from './types.ts';
import type {TrainingSession} from './session.ts';
import {renderArena} from './arena.ts';
import {visible} from './pose.ts';
const connections=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]];
export function fitCanvas(canvas:HTMLCanvasElement){
  const {width,height}=canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)){canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);}
  const ctx=canvas.getContext('2d')!;ctx.setTransform(ratio,0,0,ratio,0,0);return {ctx,width,height};
}
export function drawCamera(canvas:HTMLCanvasElement,frame:PoseFrame|null,c:Calibration|null,o:Observation|null,mirror:boolean,skeleton:boolean,demo:boolean,session:TrainingSession|null){
  const {ctx,width:w,height:h}=fitCanvas(canvas);ctx.clearRect(0,0,w,h);
  // A temporarily empty detector result is normal; never stop the UI animation loop for it.
  if(!frame||frame.points.length<17)return;
  const aspect=frame.aspect,viewAspect=w/h;
  const iw=viewAspect>aspect?h*aspect:w,ih=iw/aspect,ox=(w-iw)/2,oy=(h-ih)/2;
  const point=(i:number)=>({x:ox+(mirror?1-frame.points[i].x:frame.points[i].x)*iw,y:oy+frame.points[i].y*ih});
  if(demo){
    ctx.fillStyle='#f1f5f9';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#e2e8f0';ctx.lineWidth=1;for(let x=0;x<w;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}for(let y=0;y<h;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
    ctx.lineWidth=22;ctx.lineCap='round';ctx.strokeStyle='#94a3b8';
    for(const [a,b]of connections){const pa=point(a),pb=point(b);ctx.beginPath();ctx.moveTo(pa.x,pa.y);ctx.lineTo(pb.x,pb.y);ctx.stroke();}
    const head=point(0);ctx.fillStyle='#94a3b8';ctx.beginPath();ctx.ellipse(head.x,head.y,iw*.036,ih*.057,0,0,Math.PI*2);ctx.fill();
  }
  if(skeleton){
    ctx.strokeStyle=o?.valid?'#2563eb':'#ffb77b';ctx.lineWidth=2;
    for(const [a,b]of connections){if(!visible(frame.points[a])||!visible(frame.points[b]))continue;const pa=point(a),pb=point(b);ctx.beginPath();ctx.moveTo(pa.x,pa.y);ctx.lineTo(pb.x,pb.y);ctx.stroke();}
    ctx.fillStyle='#2563eb';for(const i of [0,11,12,13,14,15,16,23,24,27,28]){if(!visible(frame.points[i]))continue;const p=point(i);ctx.beginPath();ctx.arc(p.x,p.y,4,0,Math.PI*2);ctx.fill();}
  }
  if(c&&o?.valid){
    const virtual=(x:number,y:number)=>({x:ox+(mirror?1-(x*c.scale+c.hip.x)/aspect:(x*c.scale+c.hip.x)/aspect)*iw,y:oy+(y*c.scale+c.head.y)*ih});
    for(const [center,radius,color]of [[o.head,o.headRadius,'#2563eb'],[o.body,o.bodyRadius,'#9db8ff']] as const){const p=virtual(center.x,center.y);ctx.strokeStyle=color;ctx.setLineDash([5,5]);ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(p.x,p.y,radius.x*c.scale/aspect*iw,radius.y*c.scale*ih,0,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}
    const a=session?.attack;
    if(a){
      const p=virtual(a.anchor.x,a.anchor.y),active=session!.elapsed>=a.impact-90;
      ctx.strokeStyle=active?'#ff7d66':'#ffbc80';ctx.fillStyle=active?'#ff7d6633':'#ffbc8011';ctx.lineWidth=3;
      const rx=(a.kind==='hook'?1.15:.16)*c.scale/aspect*iw,ry=(a.kind==='hook'?.14:.18)*c.scale*ih;
      ctx.beginPath();ctx.ellipse(p.x,p.y,rx,ry,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
  }
}
export function drawArena(canvas:HTMLCanvasElement,session:TrainingSession|null,time:number,mode:string){
  const {ctx,width,height}=fitCanvas(canvas);ctx.clearRect(0,0,width,height);
  renderArena(canvas,ctx,width,height,session,time,mode);
}
