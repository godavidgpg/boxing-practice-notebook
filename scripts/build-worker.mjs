import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
await build({entryPoints:[root+'src/pose.worker.ts'],bundle:true,format:'iife',platform:'browser',target:'es2022',outfile:root+'public/pose-worker.js',minify:true});
