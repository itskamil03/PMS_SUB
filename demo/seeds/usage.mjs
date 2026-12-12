/**
 * Extra demo data for the "usage" screens, served by the generic /store and /config endpoints.
 *   store:  { <name>: { module: '<permission module>', rows: [ { id, ... } ] } }   -> GET/POST/PATCH/DELETE /api/store/<name>[/:id]
 *   config: { <name>: { module: '<permission module>', value: { ... } } }          -> GET/PUT /api/config/<name>
 *
 * usage-history: one row per company per month ({ month: 'YYYY-MM', company, users, projects, storage_gb })
 * plus one aggregate row per month (company: null) that is the sum of the company rows.
 * The newest month equals the current usage in buildSeed() (demo/server.mjs).
 * report-schedules: schedules saved from Usage Reports > Schedule Report.
 */
const CURRENT = { 1: [67, 142, 48], 2: [215, 680, 320], 3: [92, 188, 96], 4: [22, 46, 17], 5: [74, 160, 68], 6: [360, 920, 452], 7: [0, 0, 0] };
const GROWTH = [0.62, 0.7, 0.78, 0.86, 0.94, 1];

function buildHistory() {
  const now = new Date();
  const rows = []; let id = 0;
  GROWTH.forEach((g, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (GROWTH.length - 1 - i), 1);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const agg = { users: 0, projects: 0, storage_gb: 0 };
    for (const [company, [u, p, s]] of Object.entries(CURRENT)) {
      const f = i === GROWTH.length - 1 ? 1 : Math.min(1, g + (Number(company) % 3) * 0.015);
      const row = { id: ++id, month, company: Number(company), users: Math.round(u * f), projects: Math.round(p * f), storage_gb: Math.round(s * f) };
      rows.push(row);
      agg.users += row.users; agg.projects += row.projects; agg.storage_gb += row.storage_gb;
    }
    rows.push({ id: ++id, month, company: null, ...agg });
  });
  return rows;
}

export default {
  store: {
    'usage-history': { module: 'usage', rows: buildHistory() },
    'report-schedules': { module: 'usage', rows: [] },
  },
  config: {
    // DEMO DATA: the demo server holds no document records, so the Documents metric is seeded per company id.
    // The real backend should derive documents_count from its document store (see view.usage in demo/server.mjs).
    'usage-documents': { module: 'usage', value: { demo: true, by_company: { 1: 1240, 2: 5870, 3: 2105, 4: 410, 5: 1530, 6: 9320, 7: 0 } } },
  },
};
