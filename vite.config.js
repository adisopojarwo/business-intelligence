import { loadEnv } from 'vite';
import { fetchBiRate } from './lib/bi-rate.mjs';

/**
 * Saat `npm run dev` / `npm run preview`, tiru fungsi Vercel /api/bi-rate
 * memakai BPS_API_KEY dari .env (hasil di-cache 1 jam, sama seperti di Vercel).
 */
function localBiRateApi(key) {
  let cache = null;
  const mount = (server) => {
    server.middlewares.use('/api/bi-rate', async (_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      try {
        if (!cache || Date.now() - cache.t > 3600e3) cache = { t: Date.now(), data: await fetchBiRate(key) };
        res.end(JSON.stringify({ ok: true, ...cache.data }));
      } catch (e) {
        res.statusCode = 502;
        res.end(JSON.stringify({ ok: false, error: String(e.message ?? e) }));
      }
    });
  };
  return { name: 'local-bi-rate-api', configureServer: mount, configurePreviewServer: mount };
}

export default ({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: './',
    build: { chunkSizeWarningLimit: 900 },
    plugins: [localBiRateApi(env.BPS_API_KEY)],
  };
};
