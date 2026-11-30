import { execFileSync } from 'node:child_process';

function run(cmd, args) {
  execFileSync(cmd, args, { stdio: 'inherit' });
}

function capture(cmd, args) {
  return execFileSync(cmd, args, { encoding: 'utf8' }).trim();
}

function main() {
  const wasDbRunning = Boolean(capture('docker', ['compose', 'ps', '-q', 'db']));

  try {
    run('docker', ['compose', 'build', 'app']);
    run('docker', ['compose', 'up', '-d', 'db', '--wait']);

    const exists = capture('docker', [
      'compose',
      'exec',
      '-T',
      'db',
      'psql',
      '-U',
      'catraca',
      '-d',
      'postgres',
      '-tAc',
      "SELECT 1 FROM pg_database WHERE datname = 'catraca_test'",
    ]);

    if (exists !== '1') {
      run('docker', [
        'compose',
        'exec',
        '-T',
        'db',
        'psql',
        '-U',
        'catraca',
        '-d',
        'postgres',
        '-c',
        'CREATE DATABASE catraca_test',
      ]);
    }

    run('docker', [
      'compose',
      'run',
      '--rm',
      '--no-deps',
      '-e',
      'DATABASE_URL=postgres://catraca:catraca@db:5432/catraca_test',
      '-e',
      'GATEWAY_DELAY_SCALE=0.02',
      '-e',
      'PARTNER_API_KEY=catraca-partner-dev-key-2026',
      'app',
      'sh',
      '-c',
      'npx tsc --noEmit && node --test --test-concurrency=1 dist/tests/*.test.js',
    ]);
  } finally {
    if (!wasDbRunning) {
      run('docker', ['compose', 'down', '--remove-orphans']);
    }
  }
}

main();
