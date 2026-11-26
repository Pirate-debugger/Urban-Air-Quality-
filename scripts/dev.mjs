import path from 'node:path';
import { spawn } from 'node:child_process';

const children = [];
const binDir = path.resolve(import.meta.dirname, 'node_modules', '.bin');

function launch(name, binName, args) {
  const binPath = path.join(binDir, process.platform === 'win32' ? `${binName}.cmd` : binName);
  const child = spawn(binPath, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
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

launch('server', 'tsx', ['watch', 'api/_server/index.ts']);
launch('client', 'vite', []);
