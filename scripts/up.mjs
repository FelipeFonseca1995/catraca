import { execFileSync } from 'node:child_process';

function run(cmd, args) {
  execFileSync(cmd, args, { stdio: 'inherit' });
}

async function waitHealth(url, attempts = 30) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Health check failed for ${url}`);
}

async function main() {
  run('docker', ['compose', 'up', '-d', '--build', '--wait']);
  await waitHealth('http://localhost:3000/health');
  console.log('Catraca is up at http://localhost:3000');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
