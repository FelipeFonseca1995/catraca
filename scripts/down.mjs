import { execFileSync } from 'node:child_process';

execFileSync('docker', ['compose', 'down', '--remove-orphans'], { stdio: 'inherit' });
console.log('Catraca stopped.');
