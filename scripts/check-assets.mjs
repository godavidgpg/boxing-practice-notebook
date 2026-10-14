import {stat,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
for(const file of ['public/pose-worker.js','public/wasm/vision_wasm_internal.js','public/wasm/vision_wasm_internal.wasm','public/models/pose_landmarker_full.task','public/data/huggingface-summary.json','public/data/boxing-manifest.json']){
  try{if((await stat(root+file)).size<10)throw new Error('Empty file');}catch{throw new Error(`Required asset missing: ${file}. Run npm run assets and npm run datasets before building.`);}
}
const summary=JSON.parse(await readFile(root+'public/data/huggingface-summary.json','utf8'));
if(summary.rows!==2278||summary.containsVideos!==false||summary.trainedOn!==false)throw new Error('Unexpected dataset provenance');
