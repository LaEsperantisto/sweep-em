import { CONFIG } from "./config.js";

export class SaveManager {
  load() {
    try {
      const raw = localStorage.getItem(CONFIG.storageKey);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !Number.isFinite(data.seed) || !Array.isArray(data.revealed)) return null;
      return data;
    } catch { return null; }
  }

  save(state) {
    const data = {
      version: 1, seed: state.seed, density: state.density,
      revealed: [...state.revealed].slice(-CONFIG.maxRememberedCells),
      flags: [...state.flags].slice(-CONFIG.maxRememberedCells),
      locked: [...state.locked].slice(-CONFIG.maxRememberedCells),
      minesHit: state.minesHit, updatedAt: Date.now()
    };
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(data));
      return true;
    } catch (error) {
      console.warn("Could not save progress locally:", error);
      return false;
    }
  }

  clear() { localStorage.removeItem(CONFIG.storageKey); }

  loadSettings() {
    try { return { haptics: false, coordinates: true, density: CONFIG.defaultDensity, ...JSON.parse(localStorage.getItem(CONFIG.settingsKey) || "{}") }; }
    catch { return { haptics: false, coordinates: true, density: CONFIG.defaultDensity }; }
  }

  saveSettings(settings) {
    try { localStorage.setItem(CONFIG.settingsKey, JSON.stringify(settings)); } catch {}
  }
}
