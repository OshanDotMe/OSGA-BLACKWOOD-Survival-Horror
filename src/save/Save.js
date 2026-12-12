const SAVE_KEY = 'blackwood_save_v1';
const SET_KEY = 'blackwood_settings_v1';
import { normalizeSettings } from '../core/Graphics.js';

export const Save = {
  hasSave() { return !!localStorage.getItem(SAVE_KEY); },
  write(data) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); return true; }
    catch (e) { console.warn('Save failed', e); return false; }
  },
  read() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)); }
    catch (e) { return null; }
  },
  loadSettings() {
    try { return normalizeSettings(JSON.parse(localStorage.getItem(SET_KEY) || '{}')); }   // also migrates old {sens, vol, gfx} saves
    catch (e) { return normalizeSettings({}); }
  },
  saveSettings(s) { try { localStorage.setItem(SET_KEY, JSON.stringify(normalizeSettings(s))); } catch (e) {} }
};