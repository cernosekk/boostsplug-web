import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

function run(bin, args, env = {}) {
  execFileSync(process.execPath, [path.join(root, 'node_modules', bin), ...args], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// Typecheck dashboard + server
run('typescript/bin/tsc', ['--noEmit']);

// Server for Vercel function (dist-server/*.js)
run('typescript/bin/tsc', ['-p', 'tsconfig.server.json']);

// Dashboard SPA at /admin/
run('vite/bin/vite.js', ['build'], {
  VITE_BASE: '/admin/',
  VITE_OUT_DIR: 'dist/admin',
  VITE_NO_PUBLIC: '1',
});

// Dashboard images stay at /img/... on the deployed domain
const dashboardImg = path.join(root, 'public', 'img');
if (existsSync(dashboardImg)) cpSync(dashboardImg, path.join(dist, 'img'), { recursive: true });

// Preview storefront (Boostsplug) at /
for (const entry of ['index.html', 'app.js', 'styles.css', 'assets']) {
  const source = path.join(root, 'preview', entry);
  if (existsSync(source)) cpSync(source, path.join(dist, entry), { recursive: true });
}

if (!existsSync(path.join(dist, 'admin', 'index.html'))) {
  throw new Error('Dashboard build did not produce dist/admin/index.html');
}
if (!existsSync(path.join(dist, 'index.html'))) {
  throw new Error('Storefront build did not produce dist/index.html');
}
console.log('Vercel build ready: dist/ (storefront) + dist/admin/ (dashboard) + dist-server/ (api functions)');
