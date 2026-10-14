// Windows PTY adapter: keep credentials in memory and forward stdin to the official helper.
import { spawn } from 'node:child_process';
const helper = 'C:/Users/vudrk/.codex/plugins/cache/openai-curated-remote/sites/1.0.0-b/scripts/site-workflow.mjs';
const project = 'appgprj_6ac1bd16ea2c819180548d53affa0222';
const terminal = process.stdin.isTTY;
if (terminal) process.stdin.setRawMode(true);
process.stderr.write('Ready for Site workflow JSON on stdin (input is hidden).\n');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', function read(chunk) {
  input += chunk;
  if (!/[\r\n]/.test(input)) return;
  process.stdin.removeListener('data', read);
  process.stdin.pause();
  if (terminal) process.stdin.setRawMode(false);
  const child = spawn(process.execPath, [helper, '--project-id', project], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, PATH: `C:\\Program Files\\Git\\bin;${process.env.PATH}`, TAR_OPTIONS: '--force-local' },
  });
  child.stdout.pipe(process.stdout);
  child.stderr.pipe(process.stderr);
  child.on('error', error => { process.stderr.write(`Helper failed: ${error.code}\n`); process.exitCode = 1; });
  child.on('close', code => { process.exitCode = code ?? 1; });
  child.stdin.end(input.trim() + '\n');
  input = '';
});
