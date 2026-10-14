import { mkdir, copyFile, readdir, writeFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url));
const modelUrl='https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';
await mkdir(root+'public/models',{recursive:true});await mkdir(root+'public/wasm',{recursive:true});
for(const file of await readdir(root+'node_modules/@mediapipe/tasks-vision/wasm')){
  if(/\.(wasm|js)$/.test(file))await copyFile(root+'node_modules/@mediapipe/tasks-vision/wasm/'+file,root+'public/wasm/'+file);
}
// Classic worker preserves the SDK's Emscripten importScripts loader semantics.
// Keep original vendor assets intact; no eval or rewritten WASM loader is needed.
await build({entryPoints:[root+'src/pose.worker.ts'],bundle:true,format:'iife',platform:'browser',target:'es2022',outfile:root+'public/pose-worker.js',minify:true});
const target=root+'public/models/pose_landmarker_full.task';
let exists=false;try{exists=(await stat(target)).size>1_000_000;}catch{}
if(!exists){
  const response=await fetch(modelUrl,{signal:AbortSignal.timeout(90000)});if(!response.ok)throw new Error(`Model download failed: ${response.status}`);
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length<1_000_000)throw new Error('Invalid model asset');
  await writeFile(target,bytes);
  await writeFile(root+'public/models/manifest.json',JSON.stringify({model:'MediaPipe Pose Landmarker Full',url:modelUrl,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,downloadedAt:new Date().toISOString(),purpose:'pretrained-body-landmarks-not-boxing-classifier'},null,2));
}
console.log('Local MediaPipe model and WASM ready. No external asset requests during training.');
