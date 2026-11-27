import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const result = spawnSync(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'build', '--configLoader', 'native'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_CAPACITOR_BUILD: 'true' }
});
process.exit(result.status ?? 1);
