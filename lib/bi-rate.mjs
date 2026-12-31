// Pengambil data BI Rate bulanan dari Web API BPS (domain 0000, variabel 379).
// Dipakai bersama oleh: fungsi Vercel (api/bi-rate.js), server dev Vite, dan scripts/sync-bps.mjs.

const BASE = 'https://webapi.bps.go.id/v1/api';
export const BI_RATE_VAR = 379;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, key, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${BASE}/${path}/key/${key}/`, { headers: { Accept: 'application/json' } });
    const text = await res.text();
    if (text.trim().startsWith('<')) throw new Error(`Respons BPS bukan JSON (HTTP ${res.status})`);
    const json = JSON.parse(text);
    if (!json.status || json.status === 'OK') return json;
    // BPS membatasi frekuensi permintaan: tunggu lalu coba lagi
    if (/rate limit/i.test(json.message ?? '') && attempt < tries) { await sleep(attempt * 5000); continue; }
    throw new Error(`BPS: ${json.message ?? json.status}`);
  }
}

/**
 * @returns {Promise<{series: [string, number][], fetchedAt: string, source: object}>}
 *   series = [["2025-01", 5.75], ...] terurut naik.
 */
export async function fetchBiRate(key, { years = 6 } = {}) {
  if (!key) throw new Error('BPS_API_KEY belum diisi');
  // daftar tahun dipaginasi
  const th = [];
  for (let page = 1, pages = 1; page <= pages && page <= 5; page++) {
    const j = await api(`list/model/th/lang/ind/domain/0000/var/${BI_RATE_VAR}/page/${page}`, key);
    pages = j.data?.[0]?.pages ?? 1;
    if (Array.isArray(j.data?.[1])) th.push(...j.data[1]);
  }
  const rows = th.map((r) => ({ id: r.th_id, year: Number(r.th) })).filter((r) => Number.isFinite(r.year)).sort((a, b) => a.year - b.year).slice(-years);

  const map = new Map();
  for (let i = 0; i < rows.length; i += 3) { // API: maksimal 3 tahun per permintaan
    const d = await api(`list/model/data/lang/ind/domain/0000/var/${BI_RATE_VAR}/th/${rows.slice(i, i + 3).map((r) => r.id).join(';')}`, key);
    const vv = d.vervar?.[0]?.val ?? 1;
    const tv = d.turvar?.[0]?.val ?? 0;
    for (const t of d.tahun ?? []) {
      const year = String(t.label).match(/\d{4}/)?.[0];
      for (const m of d.turtahun ?? []) {
        const month = Number(m.val);
        if (!(month >= 1 && month <= 12)) continue; // lewati "Tahunan"
        const v = d.datacontent?.[`${vv}${BI_RATE_VAR}${tv}${t.val}${m.val}`];
        if (v == null || v === '') continue;
        map.set(`${year}-${String(month).padStart(2, '0')}`, Number(v));
      }
    }
  }
  const series = [...map.entries()].filter(([, v]) => Number.isFinite(v)).sort((a, b) => a[0].localeCompare(b[0]));
  if (!series.length) throw new Error('Data BI Rate kosong');
  return {
    series,
    fetchedAt: new Date().toISOString(),
    source: { provider: 'BPS Web API', domain: '0000', varId: BI_RATE_VAR, title: 'BI Rate' },
  };
}
