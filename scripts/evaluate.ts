import {readFile,writeFile} from 'node:fs/promises';
import {evaluateSamples,validateSamples} from '../src/templates.ts';
const file=process.argv[2];
if(!file){console.error('Usage: npm run evaluate -- samples.json [report.json]');process.exit(1);}
const input=JSON.parse(await readFile(file,'utf8'));
const samples=validateSamples(Array.isArray(input)?input:input.samples);
const result=evaluateSamples(samples);
console.log(JSON.stringify(result,null,2));
if(process.argv[3])await writeFile(process.argv[3],JSON.stringify(result,null,2));
