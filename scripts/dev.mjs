import path from 'node:path';
import { spawn } from 'node:child_process';

const children = [];

function launch(name, entryScript, args) {
  const scriptPath = path.resolve(import.meta.dirname, '..', entryScript);
  const child = spawn(process.execPath, [scriptPath, ...args], {
    stdio: 'inherit',
    shell: false,
    env: process.env,
  });
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
      shutdown(code);
    }
  });
  children.push(child);
}

function shutdown(exitCode = 0) {
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(exitCode);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

launch('server', 'node_modules/tsx/dist/cli.mjs', ['watch', 'api/_server/index.ts']);
launch('client', 'node_modules/vite/bin/vite.js', []);
