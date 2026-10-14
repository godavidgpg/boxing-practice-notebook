import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const repo='NealBeans/BoxingDataset',revision='f910be7fb8b5999316ed4985668d0bd404d6f8ba';
const get=async url=>{const r=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw new Error(`${url}: ${r.status}`);return await r.text();};
const info=JSON.parse(await get(`https://huggingface.co/api/datasets/${repo}/revision/${revision}`));
if(info.sha!==revision)throw new Error('Unexpected dataset revision');
const raw=await get(`https://huggingface.co/datasets/${repo}/resolve/${revision}/metadata.jsonl`);
const rows=raw.trim().split(/\r?\n/).map(line=>JSON.parse(line));
if(rows.length!==2278)throw new Error(`Expected 2278 rows, received ${rows.length}`);
const counts={},sources=new Set();
for(const row of rows){counts[row.label]=(counts[row.label]??0)+1;sources.add(row.source_video);}
const outcomes={};for(const [key,value]of Object.entries(counts)){const k=key.split('_')[0];outcomes[k]=(outcomes[k]??0)+value;}
const summary={id:repo,revision,url:`https://huggingface.co/datasets/${repo}`,checkedAt:new Date().toISOString(),rows:rows.length,sourceVideos:sources.size,labels:counts,outcomes,sha256:createHash('sha256').update(raw).digest('hex'),files:info.siblings.map(f=>f.rfilename),containsVideos:false,license:'non-commercial/academic; see original dataset terms',usage:'metadata-and-outcome-label-research-only',trainedOn:false,limitations:['No video bytes in this Hugging Face repository.','No jab/cross/hook/stance/evade labels.','A miss cannot be relabeled as an evasion.','Competition footage differs from a dorm webcam.']};
await mkdir(root+'data/huggingface',{recursive:true});await mkdir(root+'public/data',{recursive:true});
await writeFile(root+'data/huggingface/boxing-metadata.jsonl',raw);
await writeFile(root+'data/huggingface/README.upstream.md',await get(`https://huggingface.co/datasets/${repo}/resolve/${revision}/README.md`));
await writeFile(root+'public/data/huggingface-summary.json',JSON.stringify(summary,null,2));
const manifest=rows.map(row=>({id:row.file_name,sourceGroup:row.source_video,fileName:row.file_name,start:row.start_time,end:row.end_time,label:row.label,outcome:row.label.startsWith('block')?'blocked':row.label.startsWith('miss')?'miss':'hit',level:row.label.startsWith('body')?'body':row.label.startsWith('head')?'head':null,hand:row.label.includes('left')?'left':'right',action:null,localVideoAvailable:false}));
await writeFile(root+'public/data/boxing-manifest.json',JSON.stringify(manifest));
console.log(JSON.stringify({rows:summary.rows,sources:summary.sourceVideos,labels:counts,containsVideos:false,trainedOn:false},null,2));
