import { spawn } from 'node:child_process';

console.log('Starting Cinema Ticket in Offline / Local-First Mode...');
console.log('  Backend API : http://localhost:4000/api');
console.log('  Frontend UI : http://localhost:5173/cenima-website/');
console.log('  Press Ctrl+C to stop both servers.\n');

const server = spawn(process.execPath, ['server/index.js'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PAYMENT_PROVIDER_MODE: process.env.PAYMENT_PROVIDER_MODE || 'mock',
  },
});

const vite = spawn(
  process.platform === 'win32' ? 'npm.cmd' : 'npm',
  ['run', 'dev'],
  {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: {
      ...process.env,
      VITE_API_BASE_URL: process.env.VITE_API_BASE_URL || 'http://localhost:4000/api',
    },
  }
);

function shutdown() {
  if (!server.killed) server.kill('SIGTERM');
  if (!vite.killed) vite.kill('SIGTERM');
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.on('exit', (code) => {
  if (code && code !== 0) console.error(`[Backend] exited with code ${code}`);
});
vite.on('exit', (code) => {
  if (code && code !== 0) console.error(`[Frontend] exited with code ${code}`);
});
