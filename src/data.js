// Pemuatan data & utilitas umum

export const DIY = '3400';
export const NAS = '0000';

/** Urutan tetap = urutan slot warna kategori (warna mengikuti entitas, bukan peringkat). */
export const REGIONS = [
  { code: '3404', name: 'Sleman', short: 'Sleman', area: 'sleman', color: 's1' },
  { code: '3402', name: 'Bantul', short: 'Bantul', area: 'bantul', color: 's2' },
  { code: '3401', name: 'Kulon Progo', short: 'K. Progo', area: 'kulon', color: 's3' },
  { code: '3403', name: 'Gunungkidul', short: 'G. Kidul', area: 'gunung', color: 's4' },
  { code: '3471', name: 'Kota Yogyakarta', short: 'Kota Yk', area: 'kota', color: 's5' },
];
export const NAMES = { [DIY]: 'D.I. Yogyakarta', [NAS]: 'Indonesia', ...Object.fromEntries(REGIONS.map((r) => [r.code, r.name])) };

export async function loadData() {
  for (const file of ['data/bps-diy.json', 'data/sample.json']) {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}${file}`, { cache: 'no-cache' });
      if (!res.ok) continue;
      const json = await res.json();
      if (json?.indicators && Object.keys(json.indicators).length) return json;
    } catch { /* coba berkas berikutnya */ }
  }
  throw new Error('Data tidak ditemukan');
}

/** Pasangan [tahun, nilai] terurut untuk satu wilayah. */
export function points(ind, code) {
  const s = ind?.series?.[code];
  if (!s) return [];
  return Object.entries(s)
    .map(([y, v]) => [Number(y), v])
    .filter(([y, v]) => Number.isFinite(y) && v != null && Number.isFinite(v))
    .sort((a, b) => a[0] - b[0]);
}
export function latest(ind, code) {
  const p = points(ind, code);
  return p.length ? { year: p.at(-1)[0], value: p.at(-1)[1], prev: p.at(-2) ?? null } : null;
}
export function valueAt(ind, code, year) {
  const v = ind?.series?.[code]?.[String(year)];
  return v == null ? null : v;
}
/** Tahun terbaru yang tersedia untuk semua kabupaten/kota. */
export function commonLatestYear(ind) {
  const sets = REGIONS.map((r) => new Set(points(ind, r.code).map((p) => p[0])));
  if (sets.some((s) => !s.size)) return null;
  const all = [...sets[0]].filter((y) => sets.every((s) => s.has(y)));
  return all.length ? Math.max(...all) : null;
}
export function commonFirstYear(ind) {
  const sets = REGIONS.map((r) => new Set(points(ind, r.code).map((p) => p[0])));
  if (sets.some((s) => !s.size)) return null;
  const all = [...sets[0]].filter((y) => sets.every((s) => s.has(y)));
  return all.length ? Math.min(...all) : null;
}

/** Regresi linier sederhana; tahun anomali pandemi dikecualikan bila data cukup. */
export function linearTrend(pts, exclude = [2020, 2021]) {
  let use = pts.filter(([y]) => !exclude.includes(y));
  if (use.length < 3) use = pts;
  const n = use.length;
  if (n < 2) return null;
  const mx = use.reduce((a, p) => a + p[0], 0) / n;
  const my = use.reduce((a, p) => a + p[1], 0) / n;
  const sxx = use.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  const sxy = use.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0);
  const slope = sxx ? sxy / sxx : 0;
  return { slope, at: (x) => my + slope * (x - mx) };
}

// ---------- format angka (id-ID) ----------
const nf = (d) => new Intl.NumberFormat('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? '–' : nf(d).format(v));
export const fmtInt = (v) => (v == null ? '–' : nf(0).format(Math.round(v)));
export function fmtCompact(v) {
  if (v == null) return '–';
  const a = Math.abs(v);
  if (a >= 1e6) return `${fmt(v / 1e6, 2)} jt`;
  if (a >= 1e3) return `${fmt(v / 1e3, 0)} rb`;
  return fmt(v, 0);
}
export function fmtRp(v) {
  return v == null ? '–' : `Rp${nf(0).format(Math.round(v))}`;
}
/** Desimal yang wajar per satuan. */
export function decimals(unit) {
  if (unit === 'rasio') return 3;
  if (unit === 'jiwa' || unit?.startsWith('Rp')) return 0;
  return 2;
}
export const fmtBy = (ind, v) => (ind?.unit?.startsWith('Rp') ? fmtRp(v) : fmt(v, decimals(ind?.unit)));

// ---------- kalender Jawa (pasaran) ----------
const PASARAN = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'];
const DINTEN = ['Ngahad', 'Senen', 'Selasa', 'Rebo', 'Kemis', 'Jemuwah', 'Septu'];
export function javaneseDay(date = new Date()) {
  // 17 Agustus 1945 = Jemuwah Legi (titik acuan)
  const ref = Date.UTC(1945, 7, 17);
  const d = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = Math.round((d - ref) / 86400000);
  return `${DINTEN[date.getDay()]} ${PASARAN[((diff % 5) + 5) % 5]}`;
}
