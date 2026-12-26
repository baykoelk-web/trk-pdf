import { spawnSync } from 'node:child_process';

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(npxCmd, ['vite', 'build'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    ELECTRON_BUILD: 'true',
  },
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 0);
