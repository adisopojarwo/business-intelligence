#!/usr/bin/env node
/**
 * Sinkronisasi data Web API BPS -> public/data/bps-diy.json
 *
 * Pemakaian:
 *   BPS_API_KEY=xxxx npm run sync          (atau isi .env)
 *   npm run sync:catalog                   (tulis kandidat variabel ke data/bps-catalog.json)
 *
 * Kunci API tidak pernah dikirim ke browser: dashboard hanya membaca berkas JSON hasil skrip ini.
 * Dokumentasi API: https://webapi.bps.go.id/developer/
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchBiRate } from '../lib/bi-rate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://webapi.bps.go.id/v1/api';
const CATALOG_ONLY = process.argv.includes('--catalog');

// ---------- util ----------
async function loadEnv() {
  const f = path.join(ROOT, '.env');
  if (!existsSync(f)) return;
  for (const line of (await readFile(f, 'utf8')).split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s ?? '').toLowerCase().replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

let KEY = '';
async function api(pathPart, tries = 3) {
  const url = `${BASE}/${pathPart.replace(/^\//, '')}/key/${KEY}/`;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      const text = await res.text();
      if (text.trim().startsWith('<')) throw new Error(`Respons bukan JSON (HTTP ${res.status}) — server BPS menolak/membatasi akses`);
      const json = JSON.parse(text);
      if (json.status && json.status !== 'OK') throw new Error(`Status API: ${json.status} ${json.message ?? ''}`);
      return json;
    } catch (e) {
      if (i === tries - 1) throw e;
      await sleep(800 * (i + 1));
    }
  }
}

/** Kode wilayah dari label vervar BPS. `extra` = [[regex, kode], ...] dari konfigurasi. */
function regionCode(label, extra = []) {
  const l = norm(label);
  for (const [re, code] of extra) if (new RegExp(re, 'i').test(l)) return code;
  if (l.includes('indonesia')) return '0000';
  if (/kulon\s?progo/.test(l)) return '3401';
  if (/\bbantul\b/.test(l)) return '3402';
  if (/gunung\s?kidul/.test(l)) return '3403';
  if (/\bsleman\b/.test(l)) return '3404';
  if (l.includes('yogya')) {
    if (l.includes('kota')) return '3471';
    if (/^d\.?\s?i\b|^di |daerah istimewa/.test(l)) return '3400';
    return '3471'; // label "Yogyakarta" tanpa awalan = kota (mis. tabel PDRB kab/kota)
  }
  return null;
}

function pick(list, pattern) {
  if (!list?.length) return null;
  if (list.length === 1) return list[0];
  const re = pattern ? new RegExp(pattern, 'i') : null;
  return (re && list.find((x) => re.test(norm(x.label)))) || list[list.length - 1];
}

const toNum = (v) => {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  let s = String(v).replace(/\s/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); // format Indonesia: 1.234,56
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

// ---------- pencarian variabel ----------
async function searchVars(domain, ind) {
  const json = await api(`list/model/var/lang/ind/domain/${domain}/keyword/${encodeURIComponent(ind.keyword)}`);
  const rows = Array.isArray(json.data?.[1]) ? json.data[1] : [];
  const must = (ind.mustInclude ?? []).map(norm);
  return rows
    .map((r) => {
      const t = norm(r.title);
      let score = 0;
      if (must.every((m) => t.includes(m))) score += 10;
      if (ind.preferTitle && t.includes(norm(ind.preferTitle))) score += 4;
      if (domain === '0000' && t.includes('provinsi')) score += 4;
      if (domain !== '0000' && /kabupaten|kab\/kota/.test(t)) score += 2;
      if (/menurut jenis kelamin|kelompok umur|daerah tempat tinggal/.test(t) && !/kabupaten/.test(t)) score -= 2;
      return { varId: r.var_id, title: r.title, unit: r.unit, subject: r.sub_name, score };
    })
    .sort((a, b) => b.score - a.score);
}

// ---------- ambil & urai data dinamis ----------
async function fetchVar(domain, varId, opt, years) {
  // daftar tahun dari API dipaginasi: kumpulkan semua halaman
  const thAll = [];
  for (let page = 1, pages = 1; page <= pages && page <= 10; page++) {
    const th = await api(`list/model/th/lang/ind/domain/${domain}/var/${varId}/page/${page}`);
    pages = th.data?.[0]?.pages ?? 1;
    if (Array.isArray(th.data?.[1])) thAll.push(...th.data[1]);
  }
  const thRows = thAll
    .map((r) => ({ id: r.th_id, year: Number(r.th) }))
    .filter((r) => Number.isFinite(r.year) && r.year <= new Date().getFullYear())
    .sort((a, b) => a.year - b.year)
    .slice(-years);

  // API membatasi maksimal 3 tahun per permintaan
  const responses = [];
  for (let i = 0; i < thRows.length; i += 3) {
    const ids = thRows.slice(i, i + 3).map((r) => r.id).join(';');
    try { responses.push(await api(`list/model/data/lang/ind/domain/${domain}/var/${varId}/th/${ids}`)); } catch (e) { console.warn(`\n  (th ${ids}: ${e.message})`); }
    await sleep(250);
  }
  const ind = opt;
  const series = {};
  let unit = '';
  let periodLabel = '';
  for (const d of responses) {
    if (!d?.datacontent) continue;
    const v = d.var?.[0];
    unit ||= v?.unit ?? '';
    const turvar = pick(d.turvar, ind.turvar);
    const turtahun = pick(d.turtahun, ind.period);
    periodLabel ||= turtahun?.label ?? '';
    for (const vv of d.vervar ?? []) {
      const code = regionCode(vv.label, ind.vervarMap);
      if (!code) continue;
      if (domain === '0000' && code !== '0000' && code !== '3400') continue; // tabel nasional: hanya Indonesia & DIY
      for (const t of d.tahun ?? []) {
        const k = `${vv.val}${v?.val ?? varId}${turvar?.val ?? 0}${t.val}${turtahun?.val ?? 0}`;
        let val = toNum(d.datacontent[k]);
        if (val != null && ind.multiply) val *= ind.multiply;
        if (val == null) continue;
        series[code] ??= {};
        series[code][String(t.label).match(/\d{4}/)?.[0] ?? t.label] = val;
      }
    }
  }
  return { series, unit, periodLabel };
}

// ---------- main ----------
async function main() {
  await loadEnv();
  KEY = process.env.BPS_API_KEY ?? '';
  if (!KEY) {
    console.error('✖ BPS_API_KEY belum diisi. Salin .env.example menjadi .env lalu isi kunci dari https://webapi.bps.go.id/developer/');
    process.exit(1);
  }
  const cfg = JSON.parse(await readFile(path.join(ROOT, 'config/indicators.json'), 'utf8'));
  const domain = cfg.domain ?? '3400';
  const out = {
    meta: { source: 'bps', domain, generatedAt: new Date().toISOString(), note: 'Ditarik dari Web API BPS (webapi.bps.go.id)' },
    indicators: {},
  };
  const catalog = {};

  for (const ind of cfg.indicators) {
    process.stdout.write(`• ${ind.title} … `);
    try {
      const entry = { title: ind.title, unit: ind.unit, direction: ind.direction, period: ind.periodLabel, series: {}, sources: [] };
      const targets = [{ domain, varId: ind.varId, opt: ind }];
      if (ind.national) targets.push({ domain: '0000', varId: ind.nationalVarId, opt: { ...ind, ...(ind.nationalOptions ?? {}) } });

      for (const t of targets) {
        let varId = t.varId;
        if (!varId || CATALOG_ONLY) {
          const cands = await searchVars(t.domain, ind);
          catalog[`${ind.key}@${t.domain}`] = cands.slice(0, 10);
          varId ||= cands[0]?.varId;
        }
        if (CATALOG_ONLY || !varId) continue;
        const { series, unit, periodLabel } = await fetchVar(t.domain, varId, t.opt, cfg.years ?? 7);
        for (const [code, s] of Object.entries(series)) {
          // data domain DIY diutamakan untuk wilayah DIY; domain nasional hanya mengisi yang kosong
          entry.series[code] = t.domain === domain ? { ...(entry.series[code] ?? {}), ...s } : { ...s, ...(entry.series[code] ?? {}) };
        }
        entry.period ||= ind.periodLabel ?? periodLabel;
        entry.sources.push({ domain: t.domain, varId, unit });
        await sleep(300);
      }
      if (!CATALOG_ONLY) out.indicators[ind.key] = entry;
      console.log(CATALOG_ONLY ? 'kandidat dicatat' : `${Object.keys(entry.series).length} wilayah`);
    } catch (e) {
      console.log(`gagal (${e.message})`);
    }
  }

  if (CATALOG_ONLY) {
    await mkdir(path.join(ROOT, 'data'), { recursive: true });
    await writeFile(path.join(ROOT, 'data/bps-catalog.json'), JSON.stringify(catalog, null, 2));
    console.log('✔ Kandidat variabel ditulis ke data/bps-catalog.json');
    return;
  }
  // Indikator turunan: nilai (miliar Rp) dibagi penduduk (jiwa) -> juta Rp per kapita
  for (const ind of cfg.indicators.filter((i) => i.perCapitaOf)) {
    const e = out.indicators[ind.key], pop = out.indicators[ind.perCapitaOf];
    if (!e || !pop) continue;
    const s = e.series;
    if (!s['3400']) { // total provinsi = jumlah kabupaten/kota
      const kab = ['3401', '3402', '3403', '3404', '3471'];
      const yrs = Object.keys(s['3401'] ?? {}).filter((y) => kab.every((c) => s[c]?.[y] != null));
      s['3400'] = Object.fromEntries(yrs.map((y) => [y, kab.reduce((a, c) => a + s[c][y], 0)]));
    }
    for (const [code, ys] of Object.entries(s)) {
      for (const y of Object.keys(ys)) {
        const p = pop.series[code]?.[y];
        if (p) ys[y] = +((ys[y] * 1e9) / p / 1e6).toFixed(2); else delete ys[y];
      }
    }
    e.unit = ind.unit;
  }
  // BI Rate bulanan (cadangan bila fungsi /api/bi-rate tidak tersedia)
  process.stdout.write('• BI Rate (bulanan) … ');
  try {
    out.biRate = await fetchBiRate(KEY);
    console.log(`${out.biRate.series.length} bulan, terbaru ${out.biRate.series.at(-1).join(' = ')}%`);
  } catch (e) {
    console.log(`gagal (${e.message})`);
    // pertahankan data BI Rate dari sinkronisasi sebelumnya
    try {
      const prev = JSON.parse(await readFile(path.join(ROOT, 'public/data/bps-diy.json'), 'utf8'));
      if (prev.biRate?.series?.length) { out.biRate = prev.biRate; console.log('  → memakai data BI Rate sebelumnya'); }
    } catch { /* belum ada berkas lama */ }
  }
  const ok = Object.values(out.indicators).filter((i) => Object.keys(i.series).length).length;
  if (!ok) {
    console.error('✖ Tidak ada indikator yang berhasil ditarik — berkas lama tidak ditimpa.');
    process.exit(1);
  }
  await writeFile(path.join(ROOT, 'public/data/bps-diy.json'), JSON.stringify(out, null, 2));
  console.log(`✔ ${ok}/${cfg.indicators.length} indikator ditulis ke public/data/bps-diy.json`);
}

main().catch((e) => { console.error(e); process.exit(1); });
