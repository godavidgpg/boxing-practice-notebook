import test from 'node:test';
import assert from 'node:assert/strict';
import {WorkoutSession,workoutDemoFrame,measureWorkout} from '../src/workout.ts';
import type {Exercise} from '../src/workout.ts';
const run=(exercise:Exercise)=>{
  const s=new WorkoutSession(exercise,30,'demo',0);
  for(let t=0;t<=15000;t+=50){s.ingest(workoutDemoFrame(exercise,t));s.tick(t);}
  return s;
};
test('all four exercises accept their synthetic side-view and ignore the hidden side',()=>{
  for(const exercise of ['pushup','squat','lunge','plank'] as const){
    const f=workoutDemoFrame(exercise,0);for(const i of [12,14,16,24,26,28])f.points[i].visibility=0;
    const m=measureWorkout(f,exercise);assert.equal(m.valid,true,exercise);assert.equal(m.form,true,exercise);
    f.points[23].visibility=0;assert.equal(measureWorkout(f,exercise).valid,false,exercise);
  }
});
test('preparation movements are not counted and each complete cycle earns one repetition',()=>{
  for(const exercise of ['pushup','squat','lunge'] as const){
    const s=run(exercise);assert.ok(s.record.reps>=2&&s.record.reps<=3,`${exercise}: ${s.record.reps}`);assert.equal(s.record.rejected,0);
    assert.ok(s.record.elapsedMs<10000);assert.equal(s.record.source,'demo');
  }
});
test('remaining in a bent pose or standing still never repeats a count',()=>{
  for(const pose of [0,1500]){
    const s=new WorkoutSession('squat',30,'camera',0);
    for(let t=0;t<=10000;t+=50){const f=workoutDemoFrame('squat',pose);f.t=t;s.ingest(f);s.tick(t);}
    assert.equal(s.record.reps,0);
  }
});
test('plank accrues only aligned continuously observed time, with no reps',()=>{
  const s=run('plank');assert.equal(s.record.reps,0);assert.ok(s.record.heldMs>8000&&s.record.heldMs<10000);
  const held=s.record.heldMs;
  for(let t=15050;t<=17000;t+=50){const f=workoutDemoFrame('plank',t);f.points[23].y=.8;f.points[24].y=.8;s.ingest(f);s.tick(t);}
  assert.equal(s.record.heldMs,held);
});
test('lost tracking resets a partial rep and freezes the session until stable visibility returns',()=>{
  const s=new WorkoutSession('squat',30,'camera',0);
  for(let t=5000;t<=7000;t+=50){const f=workoutDemoFrame('squat',t<6200?0:1500);f.t=t;s.ingest(f);s.tick(t);}
  for(let t=7050;t<=9000;t+=50){s.ingest({t,points:[],aspect:1,latency:0});s.tick(t);}
  assert.equal(s.state,'waiting');const elapsed=s.record.elapsedMs;s.tick(9500);assert.equal(s.record.elapsedMs,elapsed);
  for(let t=10000;t<=11500;t+=50){const f=workoutDemoFrame('squat',0);f.t=t;s.ingest(f);s.tick(t);}
  assert.equal(s.state,'active');assert.equal(s.record.reps,0);
});
test('pause and resume exclude the five-second repositioning interval',()=>{
  const s=run('plank');s.pause();const held=s.record.heldMs,elapsed=s.record.elapsedMs;
  s.ingest(workoutDemoFrame('plank',16000));s.tick(16000);s.resume(17000);
  for(let t=17000;t<22000;t+=50){s.ingest(workoutDemoFrame('plank',t));s.tick(t);}
  assert.equal(s.record.heldMs,held);assert.equal(s.record.elapsedMs,elapsed);
});
test('sparse frames cannot complete a repetition or add plank hold time',()=>{
  for(const exercise of ['pushup','plank'] as const){const s=new WorkoutSession(exercise,30,'camera',0);for(let t=0;t<=18000;t+=500){s.ingest(workoutDemoFrame(exercise,t));s.tick(t);}assert.equal(s.record.reps,0);assert.equal(s.record.heldMs,0);}
});
