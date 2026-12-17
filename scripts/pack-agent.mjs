// Packs the automation page (agent.html) from a Vite build made with `--base ./` into a folder that holds only
// agent.html, the scripts and styles it loads, and agent-build.json (commit and build time).
// Usage: node scripts/pack-agent.mjs <vite outDir> <dest dir>
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const [outDir, dest] = process.argv.slice(2);
if (!outDir || !dest) {
  console.error('usage: node scripts/pack-agent.mjs <vite outDir> <dest dir>');
  process.exit(1);
}
let html = fs.readFileSync(path.join(outDir, 'agent.html'), 'utf8');
// The page is opened by automation, never installed: no web app manifest.
html = html.replace(/\s*<link rel="manifest"[^>]*>/g, '');

const todo = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const seen = new Set();
while (todo.length) {
  const rel = todo.pop();
  if (seen.has(rel)) continue;
  seen.add(rel);
  if (!rel.endsWith('.js')) continue;
  const text = fs.readFileSync(path.join(outDir, rel), 'utf8');
  for (const m of text.matchAll(/["'`](\.\/[\w\-.]+\.(?:js|css))["'`]/g)) {
    todo.push(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
  }
}

fs.rmSync(dest, { recursive: true, force: true });
fs.mkdirSync(path.join(dest, 'assets'), { recursive: true });
for (const rel of seen) fs.copyFileSync(path.join(outDir, rel), path.join(dest, rel));
fs.writeFileSync(path.join(dest, 'agent.html'), html);

let commit = process.env.GITHUB_SHA ?? '';
if (!commit) {
  try {
    commit = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    commit = 'unknown';
  }
}
fs.writeFileSync(path.join(dest, 'agent-build.json'), JSON.stringify({ commit, builtAt: new Date().toISOString(), files: seen.size + 1 }, null, 2) + '\n');
console.log(`packed agent.html and ${seen.size} files into ${dest}`);
