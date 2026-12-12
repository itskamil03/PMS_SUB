import billing from './billing.mjs';
import licences from './licences.mjs';
import notifications from './notifications.mjs';
import admin from './admin.mjs';
import usage from './usage.mjs';
import settings from './settings.mjs';
import settings2 from './settings2.mjs';
import settings3 from './settings3.mjs';

export const SEEDS = [billing, licences, notifications, admin, usage, settings, settings2, settings3];

/** Fresh copy of every store collection and config document, plus which permission module guards each. */
export function buildExtras() {
  const store = {}; const config = {}; const modules = {};
  for (const s of SEEDS) {
    for (const [name, def] of Object.entries(s.store || {})) { store[name] = structuredClone(def.rows || []); modules[`store:${name}`] = def.module; }
    for (const [name, def] of Object.entries(s.config || {})) { config[name] = structuredClone(def.value || {}); modules[`config:${name}`] = def.module; }
  }
  return { store, config, modules };
}
