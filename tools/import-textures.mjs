// Imports the CC0 photo texture sets listed in tools/texture-slots.json into the game (free, offline, no dependencies).
//  1. Download each asset's "1K-JPG .zip" from its ambientCG page (URLs are in tools/texture-slots.json).
//  2. Put the zip files (or their unzipped folders) into assets-src/textures/
//  3. npm run textures:import      (npm run textures:check only reports what it would do)
// It unzips with the `tar` that ships with Windows 10/11, copies Color / NormalGL / Roughness / AmbientOcclusion / Metalness maps to
// public/assets/textures/<slot>/, writes manifest.json (the game loads it and upgrades the procedural textures) and records each set in
// assets-src/licenses.json. Missing sets are simply skipped: the game keeps the procedural texture for that slot.
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = process.env.BW_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'assets-src', 'textures'), OUT = path.join(ROOT, 'public', 'assets', 'textures'), LEDGER = path.join(ROOT, 'assets-src', 'licenses.json');

export const MAPS = { albedo: [/_Color\.jpe?g$/i], normal: [/_NormalGL\.jpe?g$/i, /_Normal\.jpe?g$/i], rough: [/_Roughness\.jpe?g$/i], ao: [/_AmbientOcclusion\.jpe?g$/i], metal: [/_Metalness\.jpe?g$/i] };
// which of the map kinds a file name is (NormalDX is deliberately not accepted: three.js wants the OpenGL/GL convention)
export function classify(name) { for (const [k, res] of Object.entries(MAPS)) if (res.some(r => r.test(name))) return k; return null; }
// width/height of a JPEG from its header, or null
export function jpegSize(buf) {
  if (buf.length < 4 || buf[0] !== 0xFF || buf[1] !== 0xD8) return null;
  let i = 2; while (i + 9 < buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; } const m = buf[i + 1];
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  } return null;
}
// pick the files of one asset out of a list of file names (all from the same asset folder)
export function pickMaps(files, assetId) {
  const out = {}; for (const f of files) { if (!f.toLowerCase().startsWith(assetId.toLowerCase() + '_') && !f.toLowerCase().includes(assetId.toLowerCase())) continue; const k = classify(f); if (k && !out[k]) out[k] = f; } return out;
}
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];

function main() {
  const check = process.argv.includes('--check'), cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'texture-slots.json'), 'utf8'));
  fs.mkdirSync(SRC, { recursive: true });
  const manifest = { version: 1, generated: new Date().toISOString().slice(0, 10), licence: cfg.licence, source: cfg.source, slots: {} }, ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, 'utf8')) : [];
  const rows = []; let warnings = 0, errors = 0;
  for (const [slot, e] of Object.entries(cfg.slots)) {
    const id = e.asset, row = { slot, asset: id, status: '' };
    // unzip any matching zip that has not been unzipped yet
    const zip = fs.readdirSync(SRC).find(n => n.toLowerCase().endsWith('.zip') && n.toLowerCase().startsWith(id.toLowerCase() + '_'));
    const dir = path.join(SRC, id);
    if (zip && !fs.existsSync(dir) && !check) { try { fs.mkdirSync(dir, { recursive: true }); execFileSync('tar', ['-xf', path.join(SRC, zip), '-C', dir], { stdio: 'pipe' }); } catch (err) { row.status = 'could not unzip ' + zip + ' (unzip it by hand into assets-src/textures/' + id + '/)'; errors++; rows.push(row); continue; } }
    const folder = fs.existsSync(dir) ? dir : fs.readdirSync(SRC, { withFileTypes: true }).filter(d => d.isDirectory() && d.name.toLowerCase().startsWith(id.toLowerCase())).map(d => path.join(SRC, d.name))[0];
    if (!folder) { row.status = zip ? 'zip found (run without --check to unzip)' : 'MISSING - download ' + id + ' 1K-JPG from ' + e.url; rows.push(row); continue; }
    const files = walk(folder), byName = new Map(files.map(f => [path.basename(f), f])), picked = pickMaps([...byName.keys()], id);
    if (!picked.albedo) { row.status = 'no *_Color.jpg in ' + path.relative(ROOT, folder); errors++; rows.push(row); continue; }
    const entry = { asset: id, url: e.url }; let size = null;
    for (const [k, name] of Object.entries(picked)) {
      const buf = fs.readFileSync(byName.get(name)), js = jpegSize(buf);
      if (!js) { row.status = name + ' is not a readable JPEG'; errors++; break; }
      if (k === 'albedo') { size = js; if (Math.max(js.width, js.height) > 2048) { warnings++; row.warn = `${js.width}x${js.height} is larger than needed (1K recommended, ~16 MB GPU per set at 1K, ~64 MB at 2K)`; } if (Math.min(js.width, js.height) < 256) { row.status = 'too small'; errors++; break; } }
      entry[k] = `${slot}/${k}.jpg`; entry.bytes = (entry.bytes || 0) + buf.length;
      if (!check) { fs.mkdirSync(path.join(OUT, slot), { recursive: true }); fs.writeFileSync(path.join(OUT, slot, k + '.jpg'), buf); }
    }
    if (row.status) { rows.push(row); continue; }
    entry.width = size.width; entry.height = size.height; manifest.slots[slot] = entry;
    row.status = `ok ${size.width}x${size.height} maps: ${Object.keys(picked).join(',')}` + (picked.normal ? '' : '  (NO NormalGL map found - flat lighting)'); rows.push(row);
    if (!check && !ledger.some(l => l.id === 'texture:' + id)) ledger.push({ id: 'texture:' + id, kind: 'texture', slot, source: cfg.source, url: e.url, license: cfg.licence + ' (ambientCG Public Domain)', downloaded: new Date().toISOString().slice(0, 10), note: 'verify the licence line on the asset page when downloading' });
  }
  console.log('\nBLACKWOOD texture import' + (check ? ' (check only)' : '') + '\n'); for (const r of rows) console.log(r.slot.padEnd(9), r.asset.padEnd(18), r.status + (r.warn ? '  WARNING: ' + r.warn : ''));
  const n = Object.keys(manifest.slots).length; console.log(`\n${n} of ${Object.keys(cfg.slots).length} photo sets ready` + (n < Object.keys(cfg.slots).length ? '; the rest keep their procedural texture.' : '.'));
  if (!check) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2)); fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 2)); console.log('wrote public/assets/textures/manifest.json and assets-src/licenses.json'); }
  if (errors) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();