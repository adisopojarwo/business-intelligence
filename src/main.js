import './styles.css';
import * as echarts from 'echarts/core';
import { LineChart, BarChart, ScatterChart, CustomChart, MapChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, MarkPointComponent, GraphicComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import {
  DIY, NAS, REGIONS, NAMES, loadData, points, latest, valueAt, commonLatestYear, commonFirstYear,
  linearTrend, fmt, fmtInt, fmtCompact, fmtRp, fmtBy, decimals, javaneseDay,
} from './data.js';
import { buildInsights, ICONS } from './insights.js';

echarts.use([LineChart, BarChart, ScatterChart, CustomChart, MapChart, GraphicComponent, GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, MarkPointComponent, SVGRenderer]);

const $ = (s) => document.querySelector(s);
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const state = { data: null, sel: null, mapMetric: 'ikw', target: 7, targetYear: 2029, vsA: '3404', vsB: '3403' };
const charts = {};

// ===================================================== theme
function initTheme() {
  const saved = localStorage.getItem('nj-theme') ?? localStorage.getItem('jd-theme');
  const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = saved ?? (prefersDark ? 'dark' : 'light');
  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('nj-theme', next);
    renderAll();
  });
}
const T = () => ({
  ink: css('--ink'), ink2: css('--ink-2'), ink3: css('--ink-3'), grid: css('--grid'), axis: css('--axis'), surface: css('--surface'),
  s1: css('--s1'), s2: css('--s2'), s3: css('--s3'), s4: css('--s4'), s5: css('--s5'), muted: css('--s-muted'),
  good: css('--good'), bad: css('--bad'), emas: css('--emas'), font: css('--font'),
});
const alpha = (hex, a) => { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
/** Label nama seri di titik data terakhir (pengganti endLabel untuk seri dengan ekor null). */
const labelLast = (arr, text, color, t, weight = 600, position = 'right') => {
  let last = -1;
  arr.forEach((v, i) => { if (v != null) last = i; });
  return arr.map((v, i) => (i === last ? { value: v, label: { show: true, position, distance: 8, formatter: text, color, fontFamily: t.font, fontSize: 11, fontWeight: weight } } : v));
};
const regionColor = (t, code) => t[REGIONS.find((r) => r.code === code)?.color ?? 's1'];

function chart(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  charts[id]?.dispose();
  charts[id] = echarts.init(el, null, { renderer: 'svg' });
  return charts[id];
}
function baseAxis(t) {
  return {
    axisLine: { lineStyle: { color: t.axis } },
    axisTick: { show: false },
    axisLabel: { color: t.ink2, fontFamily: t.font, fontSize: 11 },
    splitLine: { lineStyle: { color: t.grid, type: 'solid' } },
  };
}
function tooltipBase(t) {
  return {
    backgroundColor: t.surface,
    borderColor: css('--line'),
    borderWidth: 1,
    padding: [10, 12],
    extraCssText: 'border-radius:12px;box-shadow:0 12px 30px -12px rgba(0,0,0,.35);',
    textStyle: { color: t.ink, fontFamily: t.font },
  };
}
const tipRow = (color, label, value) => `<div class="r"><span><i style="background:${color}"></i>${label}</span><b>${value}</b></div>`;

// ===================================================== hero & KPI
function renderHeader() {
  const now = new Date();
  $('#dateMasehi').textContent = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('#dateJawa').textContent = javaneseDay(now);

  const { meta } = state.data;
  const live = meta.source === 'bps';
  const when = new Date(meta.generatedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  $('#sourceChip').innerHTML = live
    ? `<span class="dotc" style="background:#6cc777"></span><b>API BPS</b> · sinkron ${when}`
    : `<span class="dotc" style="background:#e0a63a"></span><b>Data contoh</b> · jalankan <code>npm run sync</code> untuk angka resmi terbaru`;
  $('#methodSource').textContent = meta.note ?? '';
}

function renderHero() {
  const I = state.data.indicators;
  const code = state.sel ?? DIY;
  const where = NAMES[code];
  const pop = latest(I.population, code);
  const gr = latest(I.growth, code);
  const gdp = latest(I.grdpPerCapita, code);
  const gk = latest(I.povertyLine, DIY);
  const items = [
    { icon: 'people', lbl: 'Penduduk', val: pop ? fmtCompact(pop.value).replace(' jt', '') : '–', unit: pop && pop.value >= 1e6 ? 'juta' : '', sub: pop ? `${where} · ${pop.year}` : 'tidak tersedia' },
    { icon: 'growth', lbl: 'Pertumbuhan ekonomi', val: gr ? fmt(gr.value) : '–', unit: '%', sub: gr ? `${where} · ${gr.year}` : 'tidak tersedia' },
    { icon: 'coins', lbl: 'PDRB per kapita', val: gdp ? fmt(gdp.value, 1) : '–', unit: 'jt Rp', sub: gdp ? `${where} · ${gdp.year}` : 'tidak tersedia' },
    { icon: 'wallet', lbl: 'Garis kemiskinan', val: gk ? fmtRp(gk.value).replace('Rp', '') : '–', unit: '/kap/bln', sub: gk ? `D.I. Yogyakarta · ${gk.year}` : 'tidak tersedia' },
  ];
  $('#heroStats').innerHTML = items.map((i) => `
    <div class="hero-stat">
      <div class="lbl"><i>${ICONS[i.icon]}</i>${i.lbl}</div>
      <div class="val">${i.val}<small>${i.unit}</small></div>
      <div class="sub">${i.sub}</div>
    </div>`).join('');

  const pl = latest(I.poverty, DIY), hl = latest(I.hdi, DIY);
  $('#heroLead').innerHTML = pl && hl
    ? `Sekitar <b>${fmt(pl.value, 1)}%</b> warga DIY hidup di bawah garis kemiskinan, sementara IPM sudah mencapai <b>${fmt(hl.value)}</b>. Jelajahi di mana kesenjangan itu berada dan bagaimana arahnya.`
    : 'Ringkasan indikator pembangunan D.I. Yogyakarta.';
}

const KPI_DEF = [
  { key: 'poverty', label: 'Penduduk miskin', icon: 'heart', unit: '%', color: 's2' },
  { key: 'hdi', label: 'Indeks Pembangunan Manusia', icon: 'edu', unit: '', color: 's1' },
  { key: 'unemployment', label: 'Pengangguran terbuka', icon: 'work', unit: '%', color: 's3' },
  { key: 'gini', label: 'Gini Ratio', icon: 'scale', unit: '', color: 's5' },
];
function renderKPI() {
  const I = state.data.indicators;
  const t = T();
  const grid = $('#kpiGrid');
  grid.innerHTML = '';
  for (const k of KPI_DEF) {
    const ind = I[k.key];
    if (!ind) continue;
    const code = state.sel && latest(ind, state.sel) ? state.sel : DIY;
    const l = latest(ind, code);
    if (!l) continue;
    const d = l.prev ? l.value - l.prev[1] : 0;
    const better = ind.direction === 'lower' ? d < 0 : d > 0;
    const cls = Math.abs(d) < 1e-9 ? 'flat' : better ? 'good' : 'bad';
    const dec = decimals(ind.unit);
    const nat = latest(ind, NAS);
    const el = document.createElement('article');
    el.className = 'kpi';
    el.innerHTML = `
      <div class="kpi-top">
        <div class="kpi-icon" style="background:color-mix(in srgb, ${t[k.color]} 14%, transparent);color:${t[k.color]}">${ICONS[k.icon]}</div>
        <span class="delta ${cls}" title="Perubahan dibanding tahun sebelumnya">${ICONS[cls === 'flat' ? 'flat' : d < 0 ? 'down' : 'up']}${d > 0 ? '+' : d < 0 ? '−' : ''}${fmt(Math.abs(d), dec)} ${cls === 'good' ? '· membaik' : cls === 'bad' ? '· memburuk' : ''}</span>
      </div>
      <div class="kpi-val">${fmt(l.value, dec)}<small>${k.unit}</small></div>
      <div class="kpi-lbl">${k.label}</div>
      <div class="kpi-sub">${NAMES[code]} · ${ind.period ?? ''} ${l.year}</div>
      <div class="kpi-spark" id="spark-${k.key}"></div>
      <div class="kpi-foot"><span>Nasional</span><b>${nat ? `${fmt(nat.value, dec)}${k.unit} (${nat.year})` : '–'}</b></div>`;
    grid.appendChild(el);
    const pts = points(ind, code);
    const c = chart(`spark-${k.key}`);
    c.setOption({
      animationDuration: 700,
      grid: { left: 4, right: 4, top: 6, bottom: 4 },
      xAxis: { type: 'category', show: false, data: pts.map((p) => p[0]), boundaryGap: false },
      yAxis: { type: 'value', show: false, scale: true },
      tooltip: { ...tooltipBase(t), trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: t.axis } }, formatter: (p) => `<div class="ec-tip"><div class="t">${p[0].axisValue}</div>${tipRow(t[k.color], NAMES[code], `${fmt(p[0].value, dec)}${k.unit}`)}</div>` },
      series: [{
        type: 'line', data: pts.map((p) => p[1]), smooth: 0.3, symbol: 'circle', symbolSize: 6, showSymbol: false,
        lineStyle: { width: 2, color: t[k.color] }, itemStyle: { color: t[k.color], borderColor: t.surface, borderWidth: 2 },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: alpha(t[k.color], 0.22) }, { offset: 1, color: 'rgba(0,0,0,0)' }]) },
      }],
    });
  }
  document.querySelectorAll('[data-period]').forEach((el) => { el.textContent = I[el.dataset.period]?.period ?? 'tahunan'; });
}

// ===================================================== poverty + projection
function renderPoverty() {
  const t = T();
  const ind = state.data.indicators.poverty;
  if (!ind) return;
  const diy = points(ind, DIY), nas = points(ind, NAS);
  const lastYear = diy.at(-1)?.[0];
  const endYear = Math.max(state.targetYear, lastYear + 1);
  const firstYear = Math.min(diy[0]?.[0] ?? lastYear, nas[0]?.[0] ?? lastYear);
  const years = Array.from({ length: endYear - firstYear + 1 }, (_, i) => firstYear + i);
  const tr = linearTrend(diy);
  const map = (pts) => years.map((y) => pts.find((p) => p[0] === y)?.[1] ?? null);
  const proj = years.map((y) => (y < lastYear ? null : y === lastYear ? diy.at(-1)[1] : Math.max(0, +tr.at(y).toFixed(2))));
  const selPts = state.sel ? points(ind, state.sel) : [];

  const c = chart('chPoverty');
  const series = [
    { name: 'D.I. Yogyakarta', type: 'line', data: labelLast(map(diy), 'DIY', t.ink2, t, 600, 'top'), symbol: 'circle', symbolSize: 8, lineStyle: { width: 2.5, color: t.s1 }, itemStyle: { color: t.s1, borderColor: t.surface, borderWidth: 2 }, z: 5 },
    { name: 'Nasional', type: 'line', data: labelLast(map(nas), 'Nasional', t.ink3, t, 400), symbol: 'circle', symbolSize: 7, lineStyle: { width: 2, color: t.muted }, itemStyle: { color: t.muted, borderColor: t.surface, borderWidth: 2 } },
    { name: 'Proyeksi DIY', type: 'line', data: proj, symbol: 'none', lineStyle: { width: 2, color: t.s1, type: [5, 5], opacity: 0.7 },
      markPoint: {
        symbol: 'circle', symbolSize: 12, itemStyle: { color: t.emas, borderColor: t.surface, borderWidth: 2 },
        label: { show: true, position: 'top', formatter: `Target ${fmt(state.target, 1)}%`, color: t.ink, fontFamily: t.font, fontSize: 11, fontWeight: 700 },
        data: [{ coord: [String(state.targetYear), state.target] }],
      } },
  ];
  if (state.sel && selPts.length) {
    series.push({ name: NAMES[state.sel], type: 'line', data: labelLast(map(selPts), REGIONS.find((r) => r.code === state.sel).short, t.ink2, t), symbol: 'circle', symbolSize: 7, lineStyle: { width: 2, color: regionColor(t, state.sel) }, itemStyle: { color: regionColor(t, state.sel), borderColor: t.surface, borderWidth: 2 } });
  }
  c.setOption({
    animationDuration: 800,
    grid: { left: 40, right: 70, top: 36, bottom: 28 },
    legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 14, itemHeight: 3, textStyle: { color: t.ink2, fontFamily: t.font, fontSize: 11.5 } },
    tooltip: {
      ...tooltipBase(t), trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: t.axis } },
      formatter: (ps) => `<div class="ec-tip"><div class="t">${ps[0].axisValue}</div>${ps.filter((p) => p.value != null && !(p.seriesName === 'Proyeksi DIY' && Number(p.axisValue) === lastYear)).map((p) => tipRow(p.color, p.seriesName, `${fmt(p.value)}%`)).join('')}</div>`,
    },
    xAxis: { type: 'category', data: years.map(String), boundaryGap: false, ...baseAxis(t), splitLine: { show: false } },
    yAxis: { type: 'value', ...baseAxis(t), min: 0, axisLine: { show: false }, axisLabel: { ...baseAxis(t).axisLabel, formatter: (v) => `${v}%` } },
    series,
  });
  renderTarget(diy, tr);
}

function renderTarget(diy, tr) {
  const last = diy.at(-1);
  if (!last || !tr) return;
  const yrs = state.targetYear - last[0];
  const need = (last[1] - state.target) / yrs; // poin per tahun
  const pace = -tr.slope;
  const projAtTarget = Math.max(0, tr.at(state.targetYear));
  const onTrack = projAtTarget <= state.target;
  $('#targetRead').innerHTML = `
    Untuk mencapai <strong>${fmt(state.target, 1)}%</strong> pada ${state.targetYear}, kemiskinan perlu turun
    <strong>${fmt(need)} poin/tahun</strong>. Laju tren saat ini <b>${pace >= 0 ? '−' : '+'}${fmt(Math.abs(pace))} poin/tahun</b>
    → proyeksi ${state.targetYear}: <b>${fmt(projAtTarget)}%</b>.
    <span class="status ${onTrack ? 'good' : 'bad'}" style="margin-top:6px">${ICONS[onTrack ? 'check' : 'alert']}${onTrack ? 'Sesuai jalur' : `Perlu dipercepat ${fmt(need / Math.max(pace, 0.01), 1)}×`}</span>`;
}

// ===================================================== insights
function renderInsights(ikw) {
  const list = buildInsights(state.data.indicators, ikw);
  if (state.bi) {
    const b = biSummary(state.bi.series);
    if (b.change) list.unshift({
      tone: b.change.delta > 0 ? 'bad' : 'good', icon: b.change.delta > 0 ? 'up' : 'down',
      html: `BI Rate <b>${b.change.delta > 0 ? 'naik' : 'turun'} ${bpsAbs(b.change.delta)}</b> menjadi <b>${fmt(b.change.to)}%</b> (${monthLabel(b.change.month)}); tahun ${b.year}: ${b.up}× naik, ${b.down}× turun.`,
      note: 'Suku bunga acuan nasional — berpengaruh ke bunga KPR & kredit usaha',
    });
  }
  $('#insightList').innerHTML = list.slice(0, 7).map((x, i) => `
    <li style="animation-delay:${i * 60}ms">
      <div class="ic ${x.tone}">${ICONS[x.icon] ?? ''}</div>
      <div><p>${x.html}</p><small>${x.note ?? ''}</small></div>
    </li>`).join('');
}

// ===================================================== IKW (composite)
const IKW_COMP = [
  { key: 'hdi', label: 'IPM', dir: 1, color: 's1' },
  { key: 'poverty', label: 'Kemiskinan', dir: -1, color: 's2' },
  { key: 'unemployment', label: 'Pengangguran', dir: -1, color: 's3' },
  { key: 'grdpPerCapita', label: 'PDRB/kapita', dir: 1, color: 's4' },
];
function computeIKW() {
  const I = state.data.indicators;
  const comps = IKW_COMP.map((c) => ({ ...c, ind: I[c.key], year: commonLatestYear(I[c.key]) })).filter((c) => c.ind && c.year);
  if (!comps.length) return [];
  return REGIONS.map((r) => {
    const parts = comps.map((c) => {
      const vals = REGIONS.map((x) => valueAt(c.ind, x.code, c.year));
      const min = Math.min(...vals), max = Math.max(...vals);
      const v = valueAt(c.ind, r.code, c.year);
      let s = max === min ? 50 : ((v - min) / (max - min)) * 100;
      if (c.dir < 0) s = 100 - s;
      return { ...c, raw: v, score: s };
    });
    return { code: r.code, name: r.name, parts, score: parts.reduce((a, p) => a + p.score, 0) / parts.length };
  }).sort((a, b) => b.score - a.score);
}
function renderIKW(ikw) {
  const t = T();
  if (!ikw.length) { $('#ikwList').innerHTML = '<p class="footnote">Data komponen belum lengkap.</p>'; return; }
  const n = ikw[0].parts.length;
  $('#ikwList').innerHTML = ikw.map((r, i) => `
    <div class="ikw-row ${state.sel === r.code ? 'sel' : ''}" data-code="${r.code}" title="${r.parts.map((p) => `${p.label}: ${fmt(p.score, 0)}`).join(' · ')}">
      <span class="no">${i + 1}</span>
      <span class="nm">${r.name}</span>
      <div class="comp">${r.parts.map((p) => `<span style="width:${(p.score / n).toFixed(2)}%;background:${t[p.color]}" title="${p.label}: ${fmt(p.score, 0)} dari 100"></span>`).join('')}</div>
      <span class="sc">${fmt(r.score, 0)}</span>
    </div>`).join('') +
    `<div class="ikw-legend">${ikw[0].parts.map((p) => `<span><i style="background:${t[p.color]}"></i>${p.label}</span>`).join('')}</div>`;
  $('#ikwList').querySelectorAll('.ikw-row').forEach((el) => el.addEventListener('click', () => setSel(el.dataset.code)));
}

// ===================================================== peta wilayah (choropleth)
const MAP_METRICS = [
  { id: 'ikw', label: 'Skor IKW', unit: '', dec: 0 },
  { id: 'poverty', label: 'Kemiskinan', unit: '%', dec: 2 },
  { id: 'hdi', label: 'IPM', unit: '', dec: 2 },
  { id: 'unemployment', label: 'TPT', unit: '%', dec: 2 },
  { id: 'grdpPerCapita', label: 'PDRB/kap', unit: ' jt', dec: 1 },
];
const RAMP_LIGHT = ['#e4ebf5', '#c3d3ea', '#98b5dc', '#6a92c8', '#4471ad', '#2a5590', '#1a3c6a'];
const RAMP_DARK = ['#26314a', '#2d4166', '#355486', '#4068a6', '#5181c4', '#73a0dc', '#a3c3ee'];
const MAP_SHORT = { '3401': 'Kulon Progo', '3402': 'Bantul', '3403': 'Gunungkidul', '3404': 'Sleman', '3471': 'Kota Yk' };
function registerGeo(geo) {
  state.geo = geo;
  echarts.registerMap('diy-all', geo);
  echarts.registerMap('diy-only', { ...geo, features: geo.features.filter((f) => f.properties.diy) });
  // batas tampilan = kotak pembatas 5 kabupaten/kota DIY (+ sedikit margin)
  let x0 = 180, x1 = -180, y0 = 90, y1 = -90;
  const walk = (c) => (typeof c[0] === 'number' ? ((x0 = Math.min(x0, c[0])), (x1 = Math.max(x1, c[0])), (y0 = Math.min(y0, c[1])), (y1 = Math.max(y1, c[1]))) : c.forEach(walk));
  geo.features.filter((f) => f.properties.diy).forEach((f) => walk(f.geometry.coordinates));
  state.geoBounds = [[x0 - 0.04, y1 + 0.03], [x1 + 0.04, y0 - 0.03]];
}
function renderMap(ikw) {
  const I = state.data.indicators;
  const avail = MAP_METRICS.filter((m) => (m.id === 'ikw' ? ikw.length : commonLatestYear(I[m.id])));
  if (!avail.find((m) => m.id === state.mapMetric)) state.mapMetric = avail[0]?.id;
  $('#mapMetric').innerHTML = avail.map((m) => `<button role="tab" aria-selected="${m.id === state.mapMetric}" data-m="${m.id}">${m.label}</button>`).join('');
  $('#mapMetric').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { state.mapMetric = b.dataset.m; renderMap(ikw); }));

  const m = MAP_METRICS.find((x) => x.id === state.mapMetric);
  if (!m) return;
  const year = m.id === 'ikw' ? null : commonLatestYear(I[m.id]);
  const vals = REGIONS.map((r) => ({ r, v: m.id === 'ikw' ? ikw.find((x) => x.code === r.code)?.score : valueAt(I[m.id], r.code, year) }));
  const min = Math.min(...vals.map((x) => x.v)), max = Math.max(...vals.map((x) => x.v));
  const dark = document.documentElement.dataset.theme === 'dark';
  const ramp = dark ? RAMP_DARK : RAMP_LIGHT;
  const better = m.id === 'ikw' || I[m.id]?.direction !== 'lower' ? -1 : 1;
  const ranked = [...vals].sort((a, b) => better * (a.v - b.v));
  $('#rampLegend').innerHTML = `<span>${fmt(min, m.dec)}${m.unit}</span><span class="bar" style="background:linear-gradient(90deg, ${ramp.join(',')})"></span><span>${fmt(max, m.dec)}${m.unit}</span><span style="margin-left:6px">${year ? `· ${year}` : '· gabungan'} · #1 = terbaik</span>`;

  if (!state.geo) { $('#chMap').innerHTML = '<p class="footnote" style="padding:20px">Data batas wilayah gagal dimuat.</p>'; return; }
  const t = T();
  const showLabels = $('#optLabels').checked;
  const showNb = $('#optNeighbors').checked;
  const data = state.geo.features.filter((f) => f.properties.diy || showNb).map((f) => {
    const pr = f.properties;
    if (!pr.diy) {
      return { name: pr.name, value: null, itemStyle: { areaColor: dark ? '#252c3c' : '#ebe3d4', borderColor: dark ? '#323a4f' : '#d9ceba', borderWidth: 0.8 },
        label: { show: true, formatter: pr.name, color: t.ink3, fontSize: 10, fontFamily: t.font }, emphasis: { disabled: true }, select: { disabled: true }, tooltip: { show: false } };
    }
    const x = vals.find((y) => y.r.code === pr.code);
    const step = max === min ? 3 : Math.round(((x.v - min) / (max - min)) * (ramp.length - 1));
    const onDark = dark ? step < 4 : step >= 4;
    const ink = onDark ? '#fffaf0' : '#14253f';
    const sel = state.sel === pr.code;
    const rank = ranked.findIndex((y) => y.r.code === pr.code) + 1;
    return {
      name: pr.name, code: pr.code, value: x.v, rank,
      itemStyle: { areaColor: ramp[step], borderColor: sel ? t.emas : t.surface, borderWidth: sel ? 3 : 1.5, opacity: state.sel && !sel ? 0.55 : 1 },
      label: {
        show: true, color: ink, fontFamily: t.font,
        formatter: showLabels ? `{n|${MAP_SHORT[pr.code]}}\n{v|${fmt(x.v, m.dec)}${m.unit}}` : `{n|${MAP_SHORT[pr.code]}}`,
        rich: { n: { fontSize: 11.5, fontWeight: 700, color: ink, fontFamily: t.font, lineHeight: 16 }, v: { fontSize: 15, fontWeight: 800, color: ink, fontFamily: t.font, lineHeight: 20 } },
        // Kota Yogyakarta terlalu kecil untuk label di dalam: tampilkan sebagai "callout" di sisi timur
        ...(pr.code === '3471' ? { offset: [74, 10], backgroundColor: t.surface, borderColor: t.emas, borderWidth: 1, borderRadius: 8, padding: [4, 8], color: t.ink,
          rich: { n: { fontSize: 11, fontWeight: 700, color: t.ink, fontFamily: t.font, lineHeight: 15 }, v: { fontSize: 13, fontWeight: 800, color: t.ink, fontFamily: t.font, lineHeight: 17 } } } : {}),
      },
      emphasis: { itemStyle: { areaColor: ramp[step], borderColor: t.emas, borderWidth: 2.5 }, label: { color: ink } },
      select: { disabled: true },
    };
  });
  const c = chart('chMap');
  c.setOption({
    animationDurationUpdate: 500,
    tooltip: {
      ...tooltipBase(t), trigger: 'item',
      formatter: (p) => (p.data?.code ? `<div class="ec-tip"><div class="t">${p.name}</div>${tipRow(ramp[5], m.label + (year ? ` ${year}` : ''), `${fmt(p.value, m.dec)}${m.unit}`)}${tipRow('transparent', 'Peringkat', `#${p.data.rank} dari 5`)}</div>` : ''),
    },
    graphic: [{ type: 'text', left: 44, bottom: 74, style: { text: 'Samudra Hindia', fill: t.ink3, font: `italic 600 12px ${t.font}` } }],
    series: [{
      type: 'map', map: showNb ? 'diy-all' : 'diy-only', roam: true, scaleLimit: { min: 0.7, max: 8 },
      aspectScale: 0.99, boundingCoords: state.geoBounds, left: 12, right: 12, top: 16, bottom: 52,
      data, selectedMode: false, labelLayout: { hideOverlap: false },
    }],
  });
  c.off('click'); c.on('click', (p) => p.data?.code && setSel(p.data.code));
}
// ===================================================== paradox scatter
function renderParadox() {
  const t = T();
  const I = state.data.indicators;
  const yH = commonLatestYear(I.hdi), yP = commonLatestYear(I.poverty);
  if (!yH || !yP) return;
  const yPop = commonLatestYear(I.population);
  const pops = REGIONS.map((r) => (yPop ? valueAt(I.population, r.code, yPop) : 1));
  const pmax = Math.max(...pops);
  const order = REGIONS.map((r) => r.code).sort((a, b) => valueAt(I.hdi, a, yH) - valueAt(I.hdi, b, yH));
  const data = REGIONS.map((r, i) => ({
    name: r.name, code: r.code,
    label: { position: order.indexOf(r.code) === order.length - 1 ? 'right' : order.indexOf(r.code) % 2 ? 'bottom' : 'top' },
    value: [valueAt(I.hdi, r.code, yH), valueAt(I.poverty, r.code, yP), pops[i]],
    symbolSize: 18 + 26 * Math.sqrt(pops[i] / pmax),
    itemStyle: { color: state.sel === r.code ? t.emas : t.s1, opacity: state.sel && state.sel !== r.code ? 0.45 : 0.9, borderColor: t.surface, borderWidth: 2 },
  }));
  const hx = valueAt(I.hdi, DIY, yH) ?? latest(I.hdi, DIY)?.value;
  const py = valueAt(I.poverty, DIY, yP) ?? latest(I.poverty, DIY)?.value;
  const c = chart('chParadox');
  c.setOption({
    animationDuration: 800,
    grid: { left: 44, right: 24, top: 24, bottom: 40 },
    tooltip: { ...tooltipBase(t), trigger: 'item', formatter: (p) => `<div class="ec-tip"><div class="t">${p.name}</div>${tipRow(t.s1, `IPM ${yH}`, fmt(p.value[0]))}${tipRow(t.s1, `Kemiskinan ${yP}`, `${fmt(p.value[1])}%`)}${yPop ? tipRow(t.muted, `Penduduk ${yPop}`, fmtInt(p.value[2])) : ''}</div>` },
    xAxis: { type: 'value', name: 'IPM →', nameLocation: 'end', nameTextStyle: { color: t.ink3, fontSize: 11, padding: [28, 0, 0, -40] }, min: (v) => Math.floor(v.min - 3), max: (v) => Math.ceil(v.max + 7), ...baseAxis(t) },
    yAxis: { type: 'value', name: 'Kemiskinan (%)', nameTextStyle: { color: t.ink3, fontSize: 11, align: 'left', padding: [0, 0, 0, -36] }, min: (v) => Math.max(0, Math.floor(v.min - 2)), max: (v) => Math.ceil(v.max + 2), ...baseAxis(t), axisLine: { show: false } },
    series: [{
      type: 'scatter', data,
      label: { show: true, formatter: '{b}', distance: 6, color: t.ink, fontFamily: t.font, fontSize: 11.5, fontWeight: 600 },
      emphasis: { scale: 1.1 },
      markLine: hx && py ? {
        silent: true, symbol: 'none', lineStyle: { color: t.axis, type: 'solid', width: 1 },
        label: { color: t.ink3, fontFamily: t.font, fontSize: 10.5 },
        data: [{ xAxis: hx, label: { formatter: `IPM DIY ${fmt(hx, 1)}`, position: 'end' } }, { yAxis: py, label: { formatter: `Miskin DIY ${fmt(py, 1)}%`, position: 'insideEndTop' } }],
      } : undefined,
    }],
  });
  c.off('click'); c.on('click', (p) => setSel(p.data.code));
}

// ===================================================== Gini
function renderGini() {
  const t = T();
  const ind = state.data.indicators.gini;
  if (!ind) return;
  const diy = points(ind, DIY), nas = points(ind, NAS);
  const years = [...new Set([...diy, ...nas].map((p) => p[0]))].sort();
  const map = (pts) => years.map((y) => pts.find((p) => p[0] === y)?.[1] ?? null);
  const c = chart('chGini');
  c.setOption({
    animationDuration: 800,
    grid: { left: 44, right: 70, top: 36, bottom: 28 },
    legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 14, itemHeight: 3, textStyle: { color: t.ink2, fontFamily: t.font, fontSize: 11.5 } },
    tooltip: { ...tooltipBase(t), trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: t.axis } }, formatter: (ps) => `<div class="ec-tip"><div class="t">${ps[0].axisValue}</div>${ps.filter((p) => p.value != null).map((p) => tipRow(p.color, p.seriesName, fmt(p.value, 3))).join('')}</div>` },
    xAxis: { type: 'category', data: years.map(String), boundaryGap: false, ...baseAxis(t), splitLine: { show: false } },
    yAxis: { type: 'value', scale: true, ...baseAxis(t), axisLine: { show: false }, axisLabel: { ...baseAxis(t).axisLabel, formatter: (v) => fmt(v, 2) } },
    series: [
      { name: 'D.I. Yogyakarta', type: 'line', data: labelLast(map(diy), 'DIY', t.ink2, t), symbol: 'circle', symbolSize: 8, lineStyle: { width: 2.5, color: t.s5 }, itemStyle: { color: t.s5, borderColor: t.surface, borderWidth: 2 },
        areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: alpha(t.s5, 0.16) }, { offset: 1, color: 'rgba(0,0,0,0)' }]) } },
      { name: 'Nasional', type: 'line', data: labelLast(map(nas), 'Nasional', t.ink3, t, 400), symbol: 'circle', symbolSize: 7, lineStyle: { width: 2, color: t.muted }, itemStyle: { color: t.muted, borderColor: t.surface, borderWidth: 2 } },
    ],
  });
}

// ===================================================== growth
function renderGrowth() {
  const t = T();
  const ind = state.data.indicators.growth;
  if (!ind) return;
  const code = state.sel && points(ind, state.sel).length ? state.sel : DIY;
  const own = points(ind, code), nas = points(ind, NAS);
  const years = own.map((p) => p[0]);
  const c = chart('chGrowth');
  c.setOption({
    animationDuration: 800,
    grid: { left: 40, right: 16, top: 36, bottom: 28 },
    legend: { top: 0, left: 0, itemWidth: 12, itemHeight: 8, textStyle: { color: t.ink2, fontFamily: t.font, fontSize: 11.5 }, data: [NAMES[code], 'Nasional'] },
    tooltip: { ...tooltipBase(t), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,.08)' } }, formatter: (ps) => `<div class="ec-tip"><div class="t">${ps[0].axisValue}</div>${ps.filter((p) => p.value != null).map((p) => tipRow(p.seriesType === 'bar' ? (p.value < 0 ? t.bad : regionColor(t, code) ?? t.s1) : t.muted, p.seriesName, `${fmt(p.value)}%`)).join('')}</div>` },
    xAxis: { type: 'category', data: years.map(String), ...baseAxis(t), splitLine: { show: false } },
    yAxis: { type: 'value', ...baseAxis(t), axisLine: { show: false }, axisLabel: { ...baseAxis(t).axisLabel, formatter: (v) => `${v}%` } },
    series: [
      { name: NAMES[code], type: 'bar', barMaxWidth: 26, itemStyle: { color: code === DIY ? t.s1 : regionColor(t, code) },
        data: own.map((p) => ({ value: p[1], itemStyle: { color: p[1] < 0 ? t.bad : code === DIY ? t.s1 : regionColor(t, code), borderRadius: p[1] < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0] } })),
        label: { show: true, position: 'top', formatter: (p) => (p.dataIndex === own.length - 1 || p.value < 0 ? `${fmt(p.value, 1)}%` : ''), color: t.ink2, fontSize: 11, fontFamily: t.font } },
      { name: 'Nasional', type: 'line', data: years.map((y) => nas.find((p) => p[0] === y)?.[1] ?? null), symbol: 'circle', symbolSize: 7, lineStyle: { width: 2, color: t.muted }, itemStyle: { color: t.muted, borderColor: t.surface, borderWidth: 2 }, z: 5 },
    ],
  });
}

// ===================================================== unemployment bars
function renderUnemployment() {
  const t = T();
  const ind = state.data.indicators.unemployment;
  const y = commonLatestYear(ind);
  if (!y) return;
  const rows = REGIONS.map((r) => ({ r, v: valueAt(ind, r.code, y) })).sort((a, b) => a.v - b.v);
  const diy = valueAt(ind, DIY, y), nas = valueAt(ind, NAS, y);
  const c = chart('chUnemp');
  c.setOption({
    animationDuration: 800,
    grid: { left: 110, right: 48, top: 26, bottom: 24 },
    tooltip: { ...tooltipBase(t), trigger: 'item', formatter: (p) => `<div class="ec-tip"><div class="t">${p.name} · ${y}</div>${tipRow(p.color, 'TPT', `${fmt(p.value)}%`)}</div>` },
    xAxis: { type: 'value', ...baseAxis(t), axisLine: { show: false }, axisLabel: { ...baseAxis(t).axisLabel, formatter: (v) => `${v}%` } },
    yAxis: { type: 'category', data: rows.map((x) => x.r.name), ...baseAxis(t), axisLabel: { color: t.ink, fontFamily: t.font, fontSize: 12, fontWeight: 600 }, splitLine: { show: false } },
    series: [{
      type: 'bar', barWidth: 16,
      data: rows.map((x) => ({ value: x.v, code: x.r.code, itemStyle: { color: state.sel === x.r.code ? t.emas : t.s3, opacity: state.sel && state.sel !== x.r.code ? 0.45 : 1, borderRadius: [0, 4, 4, 0] } })),
      label: { show: true, position: 'right', formatter: (p) => `${fmt(p.value)}%`, color: t.ink2, fontFamily: t.font, fontSize: 11.5 },
      markLine: {
        silent: true, symbol: 'none', lineStyle: { type: 'solid', width: 1.5 },
        label: { fontFamily: t.font, fontSize: 10.5, color: t.ink2 },
        data: [
          diy != null ? { xAxis: diy, lineStyle: { color: t.s1 }, label: { formatter: `DIY ${fmt(diy, 2)}`, position: 'end' } } : null,
          nas != null ? { xAxis: nas, lineStyle: { color: t.muted }, label: { formatter: `Nas. ${fmt(nas, 2)}`, position: 'end' } } : null,
        ].filter(Boolean),
      },
    }],
  });
  c.off('click'); c.on('click', (p) => p.data?.code && setSel(p.data.code));
}

// ===================================================== poverty dumbbell
function renderPovRegion() {
  const t = T();
  const ind = state.data.indicators.poverty;
  const y1 = commonLatestYear(ind), y0 = commonFirstYear(ind);
  if (!y1 || !y0) return;
  const rows = REGIONS.map((r) => ({ r, a: valueAt(ind, r.code, y0), b: valueAt(ind, r.code, y1) })).sort((x, y) => x.b - y.b);
  const c = chart('chPovRegion');
  c.setOption({
    animationDuration: 800,
    grid: { left: 110, right: 30, top: 34, bottom: 24 },
    legend: { top: 0, left: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: t.ink2, fontFamily: t.font, fontSize: 11.5 } },
    tooltip: { ...tooltipBase(t), trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(127,127,127,.08)' } },
      formatter: (ps) => { const x = rows[ps[0].dataIndex]; const d = x.b - x.a; return `<div class="ec-tip"><div class="t">${x.r.name}</div>${tipRow(t.muted, String(y0), `${fmt(x.a)}%`)}${tipRow(t.s2, String(y1), `${fmt(x.b)}%`)}${tipRow('transparent', 'Perubahan', `${d < 0 ? '−' : '+'}${fmt(Math.abs(d))} poin`)}</div>`; } },
    xAxis: { type: 'value', min: 0, max: (v) => Math.ceil(v.max + 1), ...baseAxis(t), axisLine: { show: false }, axisLabel: { ...baseAxis(t).axisLabel, formatter: (v) => `${v}%` } },
    yAxis: { type: 'category', data: rows.map((x) => x.r.name), ...baseAxis(t), axisLabel: { color: t.ink, fontFamily: t.font, fontSize: 12, fontWeight: 600 }, splitLine: { show: false } },
    series: [
      { type: 'custom', silent: true, z: 1, data: rows.map((x, i) => [x.a, x.b, i]),
        renderItem: (params, api) => {
          const p0 = api.coord([api.value(0), api.value(2)]), p1 = api.coord([api.value(1), api.value(2)]);
          const selRow = state.sel && rows[api.value(2)].r.code === state.sel;
          return { type: 'line', shape: { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1] }, style: { stroke: selRow ? t.emas : t.axis, lineWidth: selRow ? 4 : 3, lineCap: 'round' } };
        } },
      { name: String(y0), type: 'scatter', symbolSize: 11, z: 2, data: rows.map((x, i) => [x.a, i]), itemStyle: { color: t.muted, borderColor: t.surface, borderWidth: 2 } },
      { name: String(y1), type: 'scatter', symbolSize: 13, z: 3, data: rows.map((x, i) => ({ value: [x.b, i], label: { position: x.b <= x.a ? 'left' : 'right' } })), itemStyle: { color: t.s2, borderColor: t.surface, borderWidth: 2 },
        label: { show: true, distance: 10, formatter: (p) => { const d = rows[p.dataIndex].b - rows[p.dataIndex].a; return `${fmt(p.value[0], 1)}% (${d < 0 ? '−' : '+'}${fmt(Math.abs(d), 1)})`; }, color: t.ink2, fontFamily: t.font, fontSize: 11 } },
    ],
  });
}

// ===================================================== population
function renderPopulation() {
  const t = T();
  const ind = state.data.indicators.population;
  const y = commonLatestYear(ind);
  if (!y) return;
  const rows = REGIONS.map((r) => ({ r, v: valueAt(ind, r.code, y) }));
  const total = rows.reduce((a, x) => a + x.v, 0);
  $('#popTotal').innerHTML = `${fmtInt(total)}<small>jiwa · total 5 kabupaten/kota · ${y}</small>`;
  $('#popSegbar').innerHTML = rows.map((x) => `<span title="${x.r.name}: ${fmt((x.v / total) * 100, 1)}%" style="width:${(x.v / total) * 100}%;background:${t[x.r.color]};opacity:${state.sel && state.sel !== x.r.code ? 0.35 : 1}"></span>`).join('');
  $('#popList').innerHTML = rows.map((x) => `<li class="${state.sel === x.r.code ? 'sel' : ''}"><i style="background:${t[x.r.color]}"></i><span>${x.r.name}</span><b>${fmtInt(x.v)}</b><span class="pct">${fmt((x.v / total) * 100, 1)}%</span></li>`).join('');
}

// ===================================================== household calculator
function renderHousehold() {
  const gk = latest(state.data.indicators.povertyLine, DIY);
  const box = $('#hhResult');
  if (!gk) { box.textContent = 'Data garis kemiskinan belum tersedia.'; return; }
  const n = Math.min(15, Math.max(1, parseInt($('#hhSize').value, 10) || 1));
  const spend = Number(String($('#hhSpend').value).replace(/\D/g, '')) || 0;
  const line = gk.value * n;
  const ratio = spend / line;
  const status = ratio < 1 ? ['bad', 'alert', 'Di bawah garis kemiskinan'] : ratio < 1.5 ? ['warn', 'alert', 'Rentan miskin (< 1,5× garis)'] : ['good', 'check', 'Di atas garis kemiskinan'];
  const max = 3;
  const pos = Math.min(ratio, max) / max * 100;
  const t = T();
  box.innerHTML = `
    <span class="status ${status[0]}">${ICONS[status[1]]}${status[2]}</span>
    <div class="gauge" aria-hidden="true">
      <span style="width:${100 / 3}%;background:color-mix(in srgb, ${t.bad} 55%, transparent)"></span>
      <span style="width:${50 / 3}%;background:color-mix(in srgb, ${t.emas} 65%, transparent)"></span>
      <span style="flex:1;background:color-mix(in srgb, ${t.good} 45%, transparent)"></span>
      <i class="pin" style="left:calc(${pos}% - 2px)"></i>
      <span class="tick" style="left:${100 / 3}%">1× garis</span>
      <span class="tick" style="left:50%">1,5×</span>
      <span class="tick" style="left:${200 / 3}%">2×</span>
    </div>
    <p>Garis kemiskinan untuk <b>${n} orang</b>: <b>${fmtRp(line)}</b>/bulan (${fmtRp(gk.value)} × ${n}, data ${gk.year}).
    Pengeluaran Anda <b>${fmt(ratio, 2)}×</b> garis tersebut${ratio < 1 ? ` — kurang <b>${fmtRp(line - spend)}</b>` : ` — selisih <b>${fmtRp(spend - line)}</b>`}.</p>`;
}
function initHousehold() {
  const spend = $('#hhSpend');
  spend.addEventListener('input', () => {
    const digits = spend.value.replace(/\D/g, '');
    spend.value = digits ? new Intl.NumberFormat('id-ID').format(Number(digits)) : '';
    renderHousehold();
  });
  $('#hhSize').addEventListener('input', renderHousehold);
  document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
    const inp = $('#hhSize');
    inp.value = Math.min(15, Math.max(1, (parseInt(inp.value, 10) || 1) + Number(b.dataset.step)));
    renderHousehold();
  }));
}

// ===================================================== versus
const VS_ROWS = [
  { key: 'poverty', label: 'Kemiskinan', unit: '%' },
  { key: 'hdi', label: 'IPM', unit: '' },
  { key: 'unemployment', label: 'Pengangguran', unit: '%' },
  { key: 'grdpPerCapita', label: 'PDRB/kapita', unit: ' jt' },
  { key: 'growth', label: 'Pertumbuhan', unit: '%' },
  { key: 'population', label: 'Penduduk', unit: '' },
];
function renderVersus() {
  const t = T();
  const I = state.data.indicators;
  const A = REGIONS.find((r) => r.code === state.vsA), B = REGIONS.find((r) => r.code === state.vsB);
  const ca = t[A.color], cb = t[B.color];
  let html = `<div class="vs-head"><span><i style="background:${ca}"></i>${A.name}</span><span>${B.name}<i style="background:${cb}"></i></span></div>`;
  for (const row of VS_ROWS) {
    const ind = I[row.key];
    const y = commonLatestYear(ind);
    if (!y) continue;
    const a = valueAt(ind, A.code, y), b = valueAt(ind, B.code, y);
    const max = Math.max(Math.abs(a), Math.abs(b)) || 1;
    const dir = ind.direction;
    const aWin = dir === 'lower' ? a < b : dir === 'higher' ? a > b : false;
    const bWin = dir === 'lower' ? b < a : dir === 'higher' ? b > a : false;
    const f = (v) => (row.key === 'population' ? fmtCompact(v) : `${fmt(v, row.key === 'grdpPerCapita' ? 1 : 2)}${row.unit}`);
    html += `<div class="vs-row">
      <span class="lv ${aWin ? 'win' : ''}">${aWin ? '✓ ' : ''}${f(a)}</span>
      <div class="bar left"><span style="width:${(Math.abs(a) / max) * 100}%;background:${ca}"></span></div>
      <span class="mid">${row.label}<br>${y}</span>
      <div class="bar"><span style="width:${(Math.abs(b) / max) * 100}%;background:${cb}"></span></div>
      <span class="rv ${bWin ? 'win' : ''}">${f(b)}${bWin ? ' ✓' : ''}</span>
    </div>`;
  }
  $('#versus').innerHTML = html;
}
function initVersus() {
  const opts = REGIONS.map((r) => `<option value="${r.code}">${r.name}</option>`).join('');
  for (const [id, k] of [['#vsA', 'vsA'], ['#vsB', 'vsB']]) {
    const el = $(id);
    el.innerHTML = opts;
    el.value = state[k];
    el.addEventListener('change', () => { state[k] = el.value; renderVersus(); });
  }
}

// ===================================================== BI Rate (pemantau suku bunga)
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const monthLabel = (ym, short = false) => { const [y, m] = ym.split('-').map(Number); return short ? `${BULAN[m - 1].slice(0, 3)} ${String(y).slice(2)}` : `${BULAN[m - 1]} ${y}`; };
const bpsAbs = (d) => `${fmtInt(Math.abs(d * 100))} bps`;
const bps = (d) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${fmtInt(Math.abs(d * 100))} bps`;
const monthsBetween = (a, b) => { const [ya, ma] = a.split('-').map(Number), [yb, mb] = b.split('-').map(Number); return (yb - ya) * 12 + (mb - ma); };

async function loadBiRate() {
  try {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), 8000);
    const res = await fetch('/api/bi-rate', { signal: ctl.signal, cache: 'no-cache' });
    clearTimeout(to);
    const j = res.ok ? await res.json() : null;
    if (j?.ok && j.series?.length) return { ...j, live: true };
  } catch { /* pakai cadangan */ }
  const fb = state.data?.biRate;
  return fb?.series?.length ? { ...fb, live: false } : null;
}
/** Ringkasan: nilai terbaru, perubahan terakhir, 12 bulan, tahun berjalan, rentang. */
function biSummary(series) {
  const last = series.at(-1);
  let change = null;
  for (let i = series.length - 1; i > 0; i--) {
    if (series[i][1] !== series[i - 1][1]) { change = { month: series[i][0], from: series[i - 1][1], to: series[i][1], delta: series[i][1] - series[i - 1][1] }; break; }
  }
  const idx12 = series.findIndex((p) => monthsBetween(p[0], last[0]) === 12);
  const year = last[0].slice(0, 4);
  let up = 0, down = 0;
  series.forEach((p, i) => { if (i && p[0].startsWith(year)) { const d = p[1] - series[i - 1][1]; if (d > 0) up++; else if (d < 0) down++; } });
  const vals = series.map((p) => p[1]);
  return { last, change, d12: idx12 >= 0 ? last[1] - series[idx12][1] : null, from12: idx12 >= 0 ? series[idx12] : null, year, up, down, min: Math.min(...vals), max: Math.max(...vals), first: series[0][0] };
}

function renderBiAlert() {
  const bi = state.bi;
  const el = $('#rateAlert');
  if (!bi) { el.hidden = true; return; }
  const s = biSummary(bi.series);
  const now = new Date();
  const nowYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const recent = s.change && monthsBetween(s.change.month, nowYm) <= 1; // perubahan bulan ini / bulan lalu
  const dismissed = localStorage.getItem('nj-bi-dismiss') === s.change?.month;
  if (!recent || dismissed) { el.hidden = true; return; }
  const up = s.change.delta > 0;
  el.className = `rate-alert ${up ? 'up' : 'down'}`;
  $('#raIcon').innerHTML = ICONS[up ? 'up' : 'down'];
  $('#raText').innerHTML = `<b>BI Rate ${up ? 'naik' : 'turun'} ${bpsAbs(s.change.delta)}</b> menjadi <b>${fmt(s.change.to)}%</b> pada ${monthLabel(s.change.month)} (sebelumnya ${fmt(s.change.from)}%). ${up ? 'Bunga kredit berpotensi ikut naik.' : 'Bunga kredit berpotensi ikut turun.'}`;
  el.hidden = false;
}

function renderBiRate() {
  const bi = state.bi;
  if (!bi) {
    $('#biAsOf').textContent = 'Data BI Rate belum tersedia';
    $('#biFresh').textContent = 'Jalankan npm run sync atau atur BPS_API_KEY di Vercel.';
    return;
  }
  const t = T();
  const s = biSummary(bi.series);
  const when = new Date(bi.fetchedAt);
  $('#biAsOf').textContent = `Posisi ${monthLabel(s.last[0])}`;
  $('#biLive').innerHTML = bi.live ? '<i></i>Langsung dari BPS' : '<i></i>Data tersimpan';
  $('#biLive').style.color = bi.live ? '' : 'var(--ink-3)';
  $('#biFresh').textContent = bi.live
    ? `Dicek langsung ke API BPS ${when.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · diperiksa ulang tiap 30 menit selama halaman terbuka.`
    : `Memakai data sinkronisasi ${when.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} (pengecekan langsung tidak tersedia).`;

  $('#biValue').innerHTML = `${fmt(s.last[1])}<small>%</small>`;
  const dEl = $('#biDelta');
  if (s.change) {
    const up = s.change.delta > 0;
    const fresh = s.change.month === s.last[0];
    dEl.className = `delta ${fresh ? (up ? 'bad' : 'good') : 'flat'}`;
    dEl.innerHTML = fresh ? `${ICONS[up ? 'up' : 'down']}${up ? 'Naik' : 'Turun'} ${bpsAbs(s.change.delta)} · ${monthLabel(s.change.month, true)}` : `${ICONS.flat}Tetap sejak ${monthLabel(s.change.month)}`;
  } else { dEl.className = 'delta flat'; dEl.innerHTML = `${ICONS.flat}Tetap`; }

  const stat = (label, value, sub) => `<div><dt>${label}</dt><dd>${value}${sub ? `<small>${sub}</small>` : ''}</dd></div>`;
  $('#biStats').innerHTML = [
    stat('Perubahan terakhir', s.change ? bps(s.change.delta) : '–', s.change ? `${monthLabel(s.change.month)}: ${fmt(s.change.from)}% → ${fmt(s.change.to)}%` : ''),
    stat('Dalam 12 bulan', s.d12 != null ? bps(s.d12) : '–', s.from12 ? `dari ${fmt(s.from12[1])}% (${monthLabel(s.from12[0], true)})` : ''),
    stat(`Keputusan ${s.year}`, `${s.up}× naik · ${s.down}× turun`, 'dihitung dari perubahan bulanan'),
    stat('Rentang', `${fmt(s.min)}% – ${fmt(s.max)}%`, `sejak ${monthLabel(s.first, true)}`),
  ].join('');

  // grafik garis bertingkat
  const range = state.biRange ?? 36;
  const ser = range ? bi.series.slice(-range) : bi.series;
  const changes = ser.map((p, i) => (i && p[1] !== ser[i - 1][1] ? { i, d: p[1] - ser[i - 1][1] } : null)).filter(Boolean);
  const c = chart('chBiRate');
  c.setOption({
    animationDuration: 700,
    grid: { left: 44, right: 20, top: 30, bottom: 28 },
    tooltip: { ...tooltipBase(t), trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: t.axis } },
      formatter: (ps) => { const i = ps[0].dataIndex; const d = i ? ser[i][1] - ser[i - 1][1] : 0; return `<div class="ec-tip"><div class="t">${monthLabel(ser[i][0])}</div>${tipRow(t.s1, 'BI Rate', `${fmt(ser[i][1])}%`)}${d ? tipRow('transparent', 'Perubahan', bps(d)) : ''}</div>`; } },
    xAxis: { type: 'category', data: ser.map((p) => monthLabel(p[0], true)), boundaryGap: false, ...baseAxis(t), splitLine: { show: false }, axisLabel: { ...baseAxis(t).axisLabel, hideOverlap: true } },
    yAxis: { type: 'value', ...baseAxis(t), axisLine: { show: false }, min: (v) => Math.max(0, Math.floor(v.min - 0.5)), max: (v) => Math.ceil(v.max + 0.5), axisLabel: { ...baseAxis(t).axisLabel, formatter: (v) => `${v}%` } },
    series: [{
      type: 'line', step: 'end', data: ser.map((p) => p[1]), symbol: 'none', lineStyle: { width: 2.5, color: t.s1 },
      areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: alpha(t.s1, 0.18) }, { offset: 1, color: 'rgba(0,0,0,0)' }]) },
      markPoint: {
        symbol: 'circle', symbolSize: 9,
        data: changes.map(({ i, d }) => ({ coord: [i, ser[i][1]], itemStyle: { color: d > 0 ? t.bad : t.good, borderColor: t.surface, borderWidth: 2 },
          label: { show: changes.length <= 12 || i === changes.at(-1).i, position: d > 0 ? 'top' : 'bottom', formatter: `${d > 0 ? '+' : '−'}${fmtInt(Math.abs(d * 100))}`, color: t.ink2, fontFamily: t.font, fontSize: 10.5, fontWeight: 700 } })),
      },
    }],
  });
  renderBiSim();
}

function renderBiSim() {
  const bi = state.bi;
  if (!bi) return;
  const s = biSummary(bi.series);
  const P = Number(String($('#simLoan').value).replace(/\D/g, '')) || 0;
  const n = Math.min(30, Math.max(1, parseInt($('#simTenor').value, 10) || 1)) * 12;
  const r0 = Math.max(0, Number($('#simRate').value) || 0);
  const delta = s.change?.delta ?? 0;
  const pay = (rate) => { const r = rate / 100 / 12; return r ? (P * r) / (1 - (1 + r) ** -n) : P / n; };
  const a = pay(r0), b = pay(r0 + delta);
  const diff = b - a;
  $('#simOut').innerHTML = !delta || !P
    ? 'Isi pinjaman untuk melihat simulasi.'
    : `Jika bank meneruskan perubahan BI Rate terakhir (<b>${bps(delta)}</b>) sepenuhnya, cicilan bulanan berubah dari <b>${fmtRp(a)}</b> menjadi <b>${fmtRp(b)}</b>, ${diff > 0 ? 'naik' : 'turun'} <b>${fmtRp(Math.abs(diff))}</b>/bulan (≈ ${fmtRp(Math.abs(diff) * 12)}/tahun).<br><span style="color:var(--ink-3)">Ilustrasi anuitas; besaran dan waktu penyesuaian bunga tiap bank berbeda.</span>`;
}

function initBiRate() {
  $('#biRange').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    state.biRange = Number(b.dataset.r);
    $('#biRange').querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    renderBiRate();
  }));
  const loan = $('#simLoan');
  loan.addEventListener('input', () => { const d = loan.value.replace(/\D/g, ''); loan.value = d ? new Intl.NumberFormat('id-ID').format(Number(d)) : ''; renderBiSim(); });
  ['#simTenor', '#simRate'].forEach((id) => $(id).addEventListener('input', renderBiSim));
  $('#raClose').addEventListener('click', () => {
    const s = state.bi && biSummary(state.bi.series);
    if (s?.change) localStorage.setItem('nj-bi-dismiss', s.change.month);
    $('#rateAlert').hidden = true;
  });
  const refresh = async () => {
    const next = await loadBiRate();
    if (!next) return;
    const changed = JSON.stringify(next.series) !== JSON.stringify(state.bi?.series);
    state.bi = next;
    if (changed) { renderBiAlert(); renderInsights(computeIKW()); }
    renderBiRate();
  };
  refresh();
  setInterval(refresh, 30 * 60 * 1000);
}

// ===================================================== table view
function openTable(kind) {
  const I = state.data.indicators;
  let title = '', head = [], body = [];
  const seriesTable = (ind, codes) => {
    const years = [...new Set(codes.flatMap((c) => points(ind, c).map((p) => p[0])))].sort();
    head = ['Wilayah', ...years];
    body = codes.filter((c) => points(ind, c).length).map((c) => [NAMES[c], ...years.map((y) => fmtBy(ind, valueAt(ind, c, y)))]);
    title = `${ind.title} (${ind.unit})`;
  };
  const all = [DIY, NAS, ...REGIONS.map((r) => r.code)];
  if (kind === 'ikw') {
    const ikw = computeIKW();
    head = ['Wilayah', ...ikw[0].parts.map((p) => `${p.label} (skor)`), 'IKW'];
    body = ikw.map((r) => [r.name, ...r.parts.map((p) => fmt(p.score, 0)), fmt(r.score, 1)]);
    title = 'Indeks Kesejahteraan Wilayah';
  } else if (kind === 'paradox') {
    const yH = commonLatestYear(I.hdi), yP = commonLatestYear(I.poverty);
    head = ['Wilayah', `IPM ${yH}`, `Kemiskinan ${yP} (%)`];
    body = REGIONS.map((r) => [r.name, fmt(valueAt(I.hdi, r.code, yH)), fmt(valueAt(I.poverty, r.code, yP))]);
    title = 'IPM vs kemiskinan';
  } else if (kind === 'biRate' && state.bi) {
    head = ['Bulan', 'BI Rate (%)', 'Perubahan'];
    body = [...state.bi.series].reverse().map((p, i, arr) => { const prev = arr[i + 1]; const d = prev ? p[1] - prev[1] : 0; return [monthLabel(p[0]), fmt(p[1]), d ? bps(d) : '–']; });
    title = 'BI Rate bulanan (sumber: BPS, var 379)';
  } else if (kind === 'povertyRegion') {
    seriesTable(I.poverty, REGIONS.map((r) => r.code));
  } else if (I[kind]) {
    seriesTable(I[kind], all);
  }
  $('#tableTitle').textContent = title;
  const tbl = $('#dataTable');
  tbl.replaceChildren();
  const thead = tbl.createTHead().insertRow();
  head.forEach((h) => { const th = document.createElement('th'); th.textContent = h; thead.appendChild(th); });
  const tb = tbl.createTBody();
  body.forEach((r) => { const tr = tb.insertRow(); r.forEach((v) => { tr.insertCell().textContent = v; }); });
  $('#tableDialog').showModal();
}

// ===================================================== selection & nav
function initRegionSelect() {
  const sel = $('#regionSelect');
  sel.innerHTML = `<option value="">Semua (DIY)</option>` + REGIONS.map((r) => `<option value="${r.code}">${r.name}</option>`).join('');
  sel.addEventListener('change', () => setSel(sel.value || null));
}
function setSel(code) {
  state.sel = state.sel === code ? null : code;
  $('#regionSelect').value = state.sel ?? '';
  renderAll();
}
function initNav() {
  const links = [...document.querySelectorAll('.nav a')];
  const obs = new IntersectionObserver((ents) => {
    for (const e of ents) if (e.isIntersecting) links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${e.target.id}`));
  }, { rootMargin: '-40% 0px -55% 0px' });
  links.forEach((a) => { const s = document.querySelector(a.getAttribute('href')); if (s) obs.observe(s); a.addEventListener('click', () => $('#sidebar').classList.remove('open')); });
  $('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  document.querySelectorAll('[data-table]').forEach((b) => b.addEventListener('click', () => openTable(b.dataset.table)));
  $('#tableClose').addEventListener('click', () => $('#tableDialog').close());
  $('#tableDialog').addEventListener('click', (e) => { if (e.target.id === 'tableDialog') $('#tableDialog').close(); });
}
function initTarget() {
  const pl = latest(state.data.indicators.poverty, DIY);
  const ty = $('#targetYear');
  if (pl) {
    ty.min = pl.year + 1;
    state.targetYear = Math.max(state.targetYear, pl.year + 1);
    ty.value = state.targetYear;
  }
  const upd = () => {
    state.target = Number($('#targetRange').value);
    state.targetYear = Number(ty.value);
    $('#targetVal').textContent = fmt(state.target, 1);
    $('#targetYearVal').textContent = state.targetYear;
    renderPoverty();
  };
  $('#targetRange').addEventListener('input', upd);
  ty.addEventListener('input', upd);
  upd();
}

// ===================================================== render all
function renderAll() {
  const ikw = computeIKW();
  renderHeader();
  renderHero();
  renderKPI();
  renderPoverty();
  renderInsights(ikw);
  renderMap(ikw);
  renderIKW(ikw);
  renderParadox();
  renderGini();
  renderGrowth();
  renderUnemployment();
  renderPovRegion();
  renderPopulation();
  renderHousehold();
  renderVersus();
  if (state.bi) { renderBiRate(); renderBiAlert(); }
}

async function boot() {
  initTheme();
  try {
    state.data = await loadData();
  } catch (e) {
    $('#heroLead').textContent = 'Data gagal dimuat. Pastikan public/data/sample.json atau bps-diy.json tersedia.';
    return;
  }
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}geo/diy.json`);
    if (res.ok) registerGeo(await res.json());
  } catch { /* peta tetap kosong dengan pesan */ }
  initRegionSelect();
  initNav();
  ['#optLabels', '#optNeighbors'].forEach((id) => $(id).addEventListener('change', () => renderMap(computeIKW())));
  $('#mapReset').addEventListener('click', () => renderMap(computeIKW()));
  initHousehold();
  initVersus();
  renderAll();
  initTarget();
  initBiRate();
  let to;
  addEventListener('resize', () => { clearTimeout(to); to = setTimeout(() => Object.values(charts).forEach((c) => !c.isDisposed() && c.resize()), 120); });
}
boot();
