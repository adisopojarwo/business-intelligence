// Fungsi serverless Vercel: GET /api/bi-rate
// Mengambil BI Rate terbaru dari Web API BPS. Kunci API dibaca dari Environment Variable
// Vercel (BPS_API_KEY) dan tidak pernah dikirim ke browser. Hasil di-cache di CDN 1 jam.
import { fetchBiRate } from '../lib/bi-rate.mjs';

export default async function handler(req, res) {
  try {
    const data = await fetchBiRate(process.env.BPS_API_KEY);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json({ ok: true, ...data });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ ok: false, error: String(e.message ?? e) });
  }
}
