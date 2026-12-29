// Generator panel "Sorotan Data": aturan sederhana yang membaca data lalu menuliskan narasi.
import { DIY, NAS, REGIONS, NAMES, latest, points, valueAt, commonLatestYear, commonFirstYear, linearTrend, fmt, fmtRp } from './data.js';

export function buildInsights(I, ikw) {
  const out = [];
  const pov = I.poverty;

  // 1. Arah kemiskinan DIY
  const pl = latest(pov, DIY);
  if (pl?.prev) {
    const d = pl.value - pl.prev[1];
    out.push({
      tone: d <= 0 ? 'good' : 'bad',
      icon: d <= 0 ? 'down' : 'up',
      html: `Kemiskinan DIY <b>${d <= 0 ? 'turun' : 'naik'} ${fmt(Math.abs(d))} poin</b> menjadi <b>${fmt(pl.value)}%</b> pada ${pl.year}.`,
      note: `Dibanding ${pl.prev[0]} (${fmt(pl.prev[1])}%)`,
    });
  }

  // 2. Kesenjangan terhadap nasional
  const nl = latest(pov, NAS);
  if (pl && nl && nl.year === pl.year) {
    const gap = pl.value - nl.value;
    out.push({
      tone: gap > 0 ? 'bad' : 'good',
      icon: 'scale',
      html: gap > 0
        ? `Tingkat kemiskinan DIY masih <b>${fmt(gap)} poin di atas</b> rata-rata nasional (${fmt(nl.value)}%).`
        : `Tingkat kemiskinan DIY <b>${fmt(-gap)} poin di bawah</b> rata-rata nasional.`,
      note: 'Pekerjaan rumah utama pembangunan daerah',
    });
  }

  // 3. Ketimpangan antarwilayah
  const y = commonLatestYear(pov);
  if (y) {
    const vals = REGIONS.map((r) => ({ r, v: valueAt(pov, r.code, y) })).sort((a, b) => b.v - a.v);
    const hi = vals[0], lo = vals.at(-1);
    out.push({
      tone: 'info',
      icon: 'map',
      html: `Kemiskinan di <b>${hi.r.name}</b> (${fmt(hi.v)}%) sekitar <b>${fmt(hi.v / lo.v, 1)}×</b> lipat <b>${lo.r.name}</b> (${fmt(lo.v)}%).`,
      note: `Data ${y} — ketimpangan antarwilayah masih lebar`,
    });

    // 4. Wilayah dengan penurunan tercepat
    const y0 = commonFirstYear(pov);
    if (y0 && y0 < y) {
      const ch = REGIONS.map((r) => ({ r, d: valueAt(pov, r.code, y) - valueAt(pov, r.code, y0) })).sort((a, b) => a.d - b.d);
      out.push({
        tone: ch[0].d < 0 ? 'good' : 'bad',
        icon: 'trophy',
        html: `<b>${ch[0].r.name}</b> mencatat perubahan kemiskinan terbaik sejak ${y0}: <b>${ch[0].d < 0 ? '−' : '+'}${fmt(Math.abs(ch[0].d))} poin</b>.`,
        note: `Paling lambat: ${ch.at(-1).r.name} (${ch.at(-1).d < 0 ? '−' : '+'}${fmt(Math.abs(ch.at(-1).d))} poin)`,
      });
    }
  }

  // 5. Paradoks IPM vs ketimpangan
  const hl = latest(I.hdi, DIY), hn = latest(I.hdi, NAS);
  const gl = latest(I.gini, DIY), gn = latest(I.gini, NAS);
  if (hl && hn && gl && gn) {
    out.push({
      tone: 'info',
      icon: 'spark',
      html: `Paradoks Jogja: IPM <b>${fmt(hl.value)}</b> jauh di atas nasional (${fmt(hn.value)}), tetapi Gini Ratio <b>${fmt(gl.value, 3)}</b> juga lebih tinggi dari nasional (${fmt(gn.value, 3)}).`,
      note: 'Kualitas hidup tinggi, namun pemerataan pengeluaran belum menyusul',
    });
  }

  // 6. Pengangguran
  const ul = latest(I.unemployment, DIY), un = latest(I.unemployment, NAS);
  if (ul && un) {
    out.push({
      tone: ul.value <= un.value ? 'good' : 'bad',
      icon: 'work',
      html: `TPT DIY <b>${fmt(ul.value)}%</b> — ${ul.value <= un.value ? 'lebih rendah' : 'lebih tinggi'} dari nasional (${fmt(un.value)}%).`,
      note: 'TPT rendah perlu dibaca bersama upah & sektor informal',
    });
  }

  // 7. Proyeksi
  const tr = linearTrend(points(pov, DIY));
  if (tr && pl) {
    const yr = pl.year + 3;
    out.push({
      tone: tr.slope < 0 ? 'good' : 'bad',
      icon: 'trend',
      html: `Jika tren berlanjut (${tr.slope < 0 ? '−' : '+'}${fmt(Math.abs(tr.slope))} poin/tahun), kemiskinan DIY sekitar <b>${fmt(Math.max(0, tr.at(yr)))}%</b> pada ${yr}.`,
      note: 'Proyeksi linier, tanpa tahun pandemi',
    });
  }

  // 8. IKW
  if (ikw?.length) {
    out.push({
      tone: 'info',
      icon: 'star',
      html: `Skor kesejahteraan gabungan tertinggi diraih <b>${ikw[0].name}</b> (${fmt(ikw[0].score, 0)}), terendah <b>${ikw.at(-1).name}</b> (${fmt(ikw.at(-1).score, 0)}).`,
      note: 'Indeks Kesejahteraan Wilayah (relatif)',
    });
  }

  // 9. Garis kemiskinan
  const gk = latest(I.povertyLine, DIY);
  if (gk?.prev) {
    const g = (gk.value / gk.prev[1] - 1) * 100;
    out.push({
      tone: 'info',
      icon: 'wallet',
      html: `Garis kemiskinan naik <b>${fmt(g, 1)}%</b> menjadi <b>${fmtRp(gk.value)}</b>/kapita/bulan (${gk.year}).`,
      note: `≈ ${fmtRp(gk.value * 4)} per bulan untuk keluarga 4 orang`,
    });
  }
  return out;
}

export const ICONS = {
  down: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 9v8H9"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg>',
  scale: '<svg viewBox="0 0 24 24"><path d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7zM19 7l-3 7a3 3 0 0 0 6 0l-3-7z"/></svg>',
  map: '<svg viewBox="0 0 24 24"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/></svg>',
  work: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/></svg>',
  trend: '<svg viewBox="0 0 24 24"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7zM4 7V5a1 1 0 0 1 1-1h11v3M16 13h2"/></svg>',
  people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/></svg>',
  growth: '<svg viewBox="0 0 24 24"><path d="M4 20h16M7 16v-4M12 16V8M17 16V5"/></svg>',
  coins: '<svg viewBox="0 0 24 24"><ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3M15 11c3.3 0 6 1.3 6 3v4c0 1.7-2.7 3-6 3s-6-1.3-6-3v-4c0-1.7 2.7-3 6-3z"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/></svg>',
  edu: '<svg viewBox="0 0 24 24"><path d="M2 9l10-5 10 5-10 5L2 9zM6 11v5c3 2.5 9 2.5 12 0v-5"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><path d="M12 3 2 20h20L12 3zM12 10v4M12 17v.5"/></svg>',
  flat: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
};
export { NAMES };
