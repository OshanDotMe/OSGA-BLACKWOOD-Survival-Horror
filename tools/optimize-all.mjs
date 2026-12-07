// Runs local Blender (headless) on licensed, manually downloaded GLBs: cleanup, scale, LOD0/1/2, texture shrink, GLB export.
// Procedural assets are already LOD-ready and are not touched here. No network is used.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { findBlender } from './lib/blender.mjs';
import { checkDownloads, DOWNLOAD_DIR, LICENSE_FILE } from './lib/licenses.mjs';

const cfg = JSON.parse(fs.readFileSync('tools/assets.config.json', 'utf8'));
const ids = cfg.assets.map(a => a.id);
const { ok, rejected } = checkDownloads(ids);

for (const r of rejected) console.warn(`REJECTED ${r.file}: ${r.reason}`);
if (!ok.length) {
  console.log(`No licensed downloads found in ${DOWNLOAD_DIR}/ (add GLBs and entries in ${LICENSE_FILE}). Nothing to optimize; procedural models are already LOD-ready.`);
  process.exit(0);
}
const blender = findBlender();
if (!blender) { console.error('Blender was not found. Install Blender (free) or set the BLENDER_PATH environment variable to its executable.'); process.exit(1); }
fs.mkdirSync('public/assets/models', { recursive: true });
let failed = 0;
for (const d of ok) {
  const a = cfg.assets.find(x => x.id === d.id);
  console.log(`blender  ${d.id}  (${d.entry.source}, ${d.entry.license})`);
  const r = spawnSync(blender, ['-b', '-P', 'tools/blender_optimize.py', '--', '--input', d.file, '--name', d.id, '--out', 'public/assets/models',
    '--height', String(a.height), '--tris', a.tris.join(','), '--tex', a.kind === 'enemy' ? '2048' : '1024'], { stdio: 'inherit' });
  if (r.error || r.status !== 0) { failed++; console.error(`  FAILED ${d.id}`); }
}
process.exit(failed ? 1 : 0);
