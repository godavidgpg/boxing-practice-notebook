import type { Vec } from './types.ts';
export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x-b.x, a.y-b.y);
export const midpoint = (a: Vec, b: Vec): Vec => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export const median = (a: number[]) => { const s=[...a].sort((x,y)=>x-y); return s[Math.floor(s.length/2)] ?? 0; };
export function segmentDistance(p: Vec, a: Vec, b: Vec): number {
  const dx=b.x-a.x,dy=b.y-a.y;
  const u=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy || 1));
  return distance(p,{x:a.x+u*dx,y:a.y+u*dy});
}
export function elbowAngle(s: Vec,e: Vec,w: Vec): number {
  const a={x:s.x-e.x,y:s.y-e.y},b={x:w.x-e.x,y:w.y-e.y};
  return Math.acos(clamp((a.x*b.x+a.y*b.y)/(Math.hypot(a.x,a.y)*Math.hypot(b.x,b.y)||1),-1,1))*180/Math.PI;
}
export function ellipseIntersects(a: Vec,ar: Vec,b: Vec,br: Vec): boolean {
  return ((a.x-b.x)/(ar.x+br.x))**2+((a.y-b.y)/(ar.y+br.y))**2 <= 1;
}
