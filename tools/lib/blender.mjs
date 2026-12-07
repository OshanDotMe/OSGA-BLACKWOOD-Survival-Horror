// Finds a locally installed Blender. Nothing is downloaded and no network is used.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const works = exe => { try { const r = spawnSync(exe, ['--version'], { encoding: 'utf8' }); return !r.error && r.status === 0; } catch { return false; } };

export function findBlender() {
  const cands = [process.env.BLENDER_PATH, 'blender'];
  for (const base of [process.env.ProgramFiles, 'C:\\Program Files']) {
    if (!base) continue;
    const dir = path.join(base, 'Blender Foundation');
    if (fs.existsSync(dir)) {
      fs.readdirSync(dir).filter(d => d.startsWith('Blender')).sort().reverse().forEach(d => cands.push(path.join(dir, d, 'blender.exe')));
    }
  }
  cands.push('/Applications/Blender.app/Contents/MacOS/Blender');
  for (const c of cands) if (c && works(c)) return c;
  return null;
}
