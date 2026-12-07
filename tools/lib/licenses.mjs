// License gate for manually downloaded models. Only assets you have recorded as CC0 / public domain are processed.
// This tool cannot verify a license online (the pipeline is offline); it makes sure you recorded one deliberately.
import fs from 'node:fs';
import path from 'node:path';

export const DOWNLOAD_DIR = 'assets-src/downloaded';
export const LICENSE_FILE = 'assets-src/licenses.json';
const ALLOWED = ['CC0', 'CC0-1.0', 'CC0 1.0', 'PUBLIC DOMAIN'];

export function loadLicenses() {
  if (!fs.existsSync(LICENSE_FILE)) return [];
  try { const d = JSON.parse(fs.readFileSync(LICENSE_FILE, 'utf8')); return Array.isArray(d) ? d : []; }
  catch (e) { console.error(`Could not parse ${LICENSE_FILE}: ${e.message}`); return []; }
}

// Returns { ok: [{id, file, entry}], rejected: [{file, reason}] }
export function checkDownloads(assetIds) {
  const out = { ok: [], rejected: [] };
  if (!fs.existsSync(DOWNLOAD_DIR)) return out;
  const lic = loadLicenses();
  for (const f of fs.readdirSync(DOWNLOAD_DIR)) {
    const ext = path.extname(f).toLowerCase();
    if (ext === '.gltf') { out.rejected.push({ file: f, reason: 'plain .gltf is not supported, export or convert it to a single .glb first' }); continue; }
    if (ext !== '.glb') continue;
    const id = path.basename(f, ext);
    if (!assetIds.includes(id)) { out.rejected.push({ file: f, reason: `file name must match an asset id in tools/assets.config.json (${assetIds.join(', ')})` }); continue; }
    const e = lic.find(x => x.id === id);
    if (!e) { out.rejected.push({ file: f, reason: `no entry for "${id}" in ${LICENSE_FILE}` }); continue; }
    if (!ALLOWED.includes(String(e.license || '').trim().toUpperCase())) { out.rejected.push({ file: f, reason: `license "${e.license}" is not CC0 / public domain` }); continue; }
    if (!e.source || !/^https?:\/\//.test(e.url || '')) { out.rejected.push({ file: f, reason: 'entry needs "source" and the asset page "url"' }); continue; }
    out.ok.push({ id, file: path.join(DOWNLOAD_DIR, f), entry: e });
  }
  return out;
}

export function hasDownload(id) { return fs.existsSync(path.join(DOWNLOAD_DIR, `${id}.glb`)); }
