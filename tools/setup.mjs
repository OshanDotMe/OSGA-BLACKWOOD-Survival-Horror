// npm run assets:setup: create folders, generate the procedural models, build the manifest, report what is installed.
import fs from 'node:fs';
import { generate } from './make-procedural.mjs';
import { buildManifest } from './build-manifest.mjs';
import { findBlender } from './lib/blender.mjs';
import { DOWNLOAD_DIR, LICENSE_FILE } from './lib/licenses.mjs';

const major = +process.versions.node.split('.')[0];
if (major < 18) { console.error(`Node 18+ is required (found ${process.versions.node}).`); process.exit(1); }

for (const d of [DOWNLOAD_DIR, 'public/assets/models']) fs.mkdirSync(d, { recursive: true });
if (!fs.existsSync(LICENSE_FILE)) fs.writeFileSync(LICENSE_FILE, '[]\n');
const note = `${DOWNLOAD_DIR}/README.txt`;
if (!fs.existsSync(note)) fs.writeFileSync(note, [
  'Put manually downloaded CC0 models here as <asset id>.glb (ids are in tools/assets.config.json, e.g. sedan.glb).',
  'Only Poly Haven (CC0), Kenney (CC0) or other CC0/public-domain assets. Check the license on the asset page yourself.',
  'Then add an entry to assets-src/licenses.json:',
  '  { "id": "sedan", "source": "Poly Haven", "author": "Name", "license": "CC0", "url": "https://polyhaven.com/a/..." }',
  'Then run: npm run assets:finish',
  'Files without a matching CC0 entry are rejected and never processed.', ''].join('\n'));

const cfg = JSON.parse(fs.readFileSync('tools/assets.config.json', 'utf8'));
console.log('Generating procedural models (offline, no Blender needed) ...');
for (const r of await generate(cfg)) console.log(`  ${r.id.padEnd(10)} ${r.status}${r.tris ? `  tris LOD0/1/2: ${r.tris.join('/')}` : ''}`);
const ids = buildManifest();
console.log(`Manifest written with ${ids.length} asset(s).`);
const b = findBlender();
console.log(b ? `Blender found: ${b} (only needed for downloaded GLBs)` : 'Blender not found (only needed to optimize downloaded GLBs; set BLENDER_PATH if installed).');
console.log('Done. Run npm run dev.');
