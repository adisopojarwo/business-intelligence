// Membuat laporan PDF dari laporan.html: node docs/laporan/build-pdf.cjs
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const src = path.join(__dirname, 'laporan.html');
  const out = path.join(__dirname, 'Laporan-Niti-Jogja.pdf');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 1200 } });
  await p.goto('file://' + src, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const over = await p.$$eval('.page', (pages) => pages.map((pg, i) => {
    const body = pg.querySelector('.body');
    return body && body.scrollHeight > body.clientHeight + 1 ? `halaman ${i + 1}: lebih ${body.scrollHeight - body.clientHeight}px` : null;
  }).filter(Boolean));
  if (over.length) console.warn('⚠ Isi melebihi halaman:\n  ' + over.join('\n  '));
  await p.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
  console.log('✔ ' + out);
  await b.close();
})();
