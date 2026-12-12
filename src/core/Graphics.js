// Graphics settings model: presets, validation/migration and the lookup tables the renderer uses.
// Pure data and functions (no DOM, no three.js) so it can be unit-tested in Node.
export const BASE_EXPOSURE = 1.3;   // the scene's tuned tone-mapping exposure at brightness 1
export const OPTIONS = {
  shadows: ['off', 'low', 'medium', 'high'],
  lighting: ['simple', 'full'],
  resolution: [1, 1.5, 2],        // pixel-ratio cap
  viewDist: [90, 110, 150],       // camera far plane in metres (FogExp2 0.027 hides everything past ~90 m anyway)
  fog: ['simple', 'full'],
  rain: ['off', 'light', 'full'],
  grain: [false, true],
  lightning: [false, true],
};
export const PRESETS = {
  low:    { shadows: 'off',    lighting: 'simple', resolution: 1,   viewDist: 90,  fog: 'simple', rain: 'light', grain: false, lightning: true },
  medium: { shadows: 'medium', lighting: 'full',   resolution: 1.5, viewDist: 110, fog: 'full',   rain: 'full',  grain: true,  lightning: true },
  high:   { shadows: 'high',   lighting: 'full',   resolution: 2,   viewDist: 150, fog: 'full',   rain: 'full',  grain: true,  lightning: true },
};
export const SHADOW = {   // moon = the big directional shadow, flash = the flashlight spot shadow
  off:    { moon: false, flash: false, moonSize: 1024, flashSize: 512,  ext: 36, vegDist: 0 },
  low:    { moon: false, flash: true,  moonSize: 1024, flashSize: 512,  ext: 36, vegDist: 24 },
  medium: { moon: true,  flash: true,  moonSize: 1024, flashSize: 1024, ext: 36, vegDist: 24 },     // trees and bushes only cast shadows within vegDist metres of the player
  high:   { moon: true,  flash: true,  moonSize: 2048, flashSize: 2048, ext: 45, vegDist: Infinity },
};
export const RAIN_COUNT = { off: 0, light: 900, full: 1800 };
export const BRIGHTNESS = { min: 0.6, max: 1.6, def: 1 };
export const DEFAULT_PRESET = 'medium';
export const GFX_KEYS = Object.keys(OPTIONS);

const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const pick = (v, list, d) => (list.includes(v) ? v : d);

// Which preset these values equal, or 'custom'
export function matchPreset(s) {
  for (const [name, p] of Object.entries(PRESETS)) if (GFX_KEYS.every(k => s[k] === p[k])) return name;
  return 'custom';
}
// Accepts anything (old saves {sens,vol,gfx}, partial or corrupt data) and returns a complete, valid settings object.
export function normalizeSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const base = PRESETS[r.gfx] || PRESETS[DEFAULT_PRESET];   // missing fields come from the saved preset name (migrates old saves)
  const s = { sens: num(r.sens, 0.3, 2.5, 1), vol: num(r.vol, 0, 1, 0.8), brightness: num(r.brightness, BRIGHTNESS.min, BRIGHTNESS.max, BRIGHTNESS.def), perf: r.perf === true };   // perf = show the performance readout (not part of any preset)
  for (const k of GFX_KEYS) s[k] = pick(r[k], OPTIONS[k], base[k]);
  s.gfx = matchPreset(s);
  return s;
}
export function applyPreset(s, name) {
  if (!PRESETS[name]) return { ...s };
  return { ...s, ...PRESETS[name], gfx: name };
}
export const defaultSettings = () => normalizeSettings({});
// Callers that still pass a preset name (old API) get the full settings for it
export const asSettings = q => (typeof q === 'string' ? normalizeSettings({ gfx: q }) : normalizeSettings(q));