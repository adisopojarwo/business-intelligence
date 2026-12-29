# Niti Jogja — Dashboard Statistik D.I. Yogyakarta

Dashboard statistik Daerah Istimewa Yogyakarta berbasis **Web API BPS**. Tema visual "Sogan & Nila" diambil dari warna batik klasik Yogyakarta (nila, sogan, gading, emas prada), dengan motif **kawung** di sidebar dan **parang** di banner. Tersedia mode terang dan mode malam.

## Isi dashboard

| Bagian | Isi | Manfaat bagi pembaca |
|---|---|---|
| Ringkasan | Penduduk, pertumbuhan ekonomi, PDRB per kapita, garis kemiskinan, plus tanggal Masehi dan **hari pasaran Jawa** | Gambaran cepat kondisi DIY |
| Indikator utama | Kemiskinan, IPM, TPT, dan Gini, masing-masing dengan sparkline, perubahan tahunan (membaik/memburuk), dan angka nasional | Arah tiap indikator terlihat sekilas |
| Kemiskinan & target | Tren DIY vs nasional, proyeksi linier, dan **simulator target** (geser target dan tahun) | Menjawab pertanyaan "dengan laju sekarang, apakah target tercapai?" |
| Sorotan Data | Narasi yang dibuat dari data, misalnya kesenjangan dengan nasional, wilayah terbaik/terlambat, dan proyeksi | Pembaca awam langsung mendapat insight |
| Peta wilayah | Peta choropleth batas kabupaten/kota DIY dengan lapisan IKW, kemiskinan, IPM, TPT, PDRB/kapita; opsi label nilai, wilayah sekitar (Jawa Tengah), zoom/geser, klik untuk menyorot | Melihat di mana masalah terkonsentrasi |
| **Indeks Kesejahteraan Wilayah** | Skor gabungan IPM, kemiskinan, TPT, dan PDRB/kapita (min–maks, bobot sama) | Satu angka untuk membandingkan wilayah |
| **Paradoks Jogja** | Scatter IPM vs kemiskinan (ukuran gelembung = jumlah penduduk) dan Gini DIY vs nasional | Menunjukkan bahwa IPM tinggi tidak berarti merata |
| Ekonomi & kerja | Pertumbuhan PDRB (termasuk kontraksi 2020) dan TPT per wilayah dengan garis acuan DIY dan nasional | Pemulihan ekonomi dan pasar kerja |
| Kependudukan | Dumbbell perubahan kemiskinan per wilayah dan sebaran penduduk | Siapa yang membaik paling cepat |
| **Pemantau BI Rate** | Banner pemberitahuan saat BI Rate naik/turun, status terkini, grafik bulanan dengan titik perubahan, dan simulasi dampak ke cicilan kredit | Warga langsung tahu arah suku bunga dan efeknya ke cicilan |
| **Cek Posisi Rumah Tangga** | Kalkulator: pengeluaran keluarga dibanding garis kemiskinan × jumlah anggota | Alat edukasi langsung untuk warga |
| **Bandingkan Dua Wilayah** | Perbandingan head-to-head 6 indikator | Bahan advokasi/diskusi antardaerah |

Fitur lain: filter **Sorot wilayah** (menyorot satu kabupaten/kota di semua grafik), tombol **Lihat tabel** di setiap grafik, palet yang divalidasi ramah buta warna, dan tampilan responsif.

## Menjalankan

```bash
npm install
cp .env.example .env      # isi BPS_API_KEY dari https://webapi.bps.go.id/developer/
npm run sync              # perbarui data resmi → public/data/bps-diy.json
npm run dev               # buka http://localhost:5173
```

`public/data/bps-diy.json` sudah berisi data resmi BPS hasil sinkronisasi 15 Desember 2026 (data sampai 2025/2026). Jika berkas itu dihapus, dashboard memakai `public/data/sample.json`, yaitu **data contoh** berupa perkiraan dari publikasi BPS. Sidebar menampilkan label "Data contoh" selama data contoh yang dipakai. Jangan kutip angka ini sebelum sinkronisasi dijalankan.

## Cara kerja sinkronisasi BPS

- API BPS membatasi `th` maksimal 3 tahun per permintaan dan memaginasi daftar tahun; skrip menangani keduanya.
- PDRB per kapita tidak tersedia sebagai tabel tersendiri, jadi dihitung dari PDRB ADHB tahunan (var 549) dibagi proyeksi penduduk (var 367).
- `config/indicators.json` mendaftar indikator beserta `varId` yang sudah diverifikasi. Skrip mencari variabel lewat **kata kunci** di domain `3400` (DIY) dan `0000` (nasional, sebagai pembanding), lalu memilih rincian (turvar) dan periode (mis. *Maret*, *Agustus*) dengan regex.
- Kunci API **hanya dipakai di Node**, tidak pernah dikirim ke browser.
- Jika variabel yang dipilih otomatis kurang tepat, jalankan `npm run sync:catalog`, buka `data/bps-catalog.json`, lalu isi `varId` / `nationalVarId` di `config/indicators.json`.
- `.github/workflows/sync-bps.yml` menyinkronkan data otomatis setiap hari (commit hanya bila ada data baru). Tambahkan secret repo `BPS_API_KEY` agar workflow ini berjalan.

## Aset

- **Logo**: emblem Kraton Ngayogyakarta Hadiningrat (`public/brand/emblem-kraton.svg`), berlatar transparan. Emblem ini adalah lambang resmi Kasultanan; pastikan penggunaannya sesuai ketentuan yang berlaku untuk keperluan Anda.
- **Batas wilayah peta**: `public/geo/diy.json`, diekstrak dari GADM (gadm.org) via `github.com/rifani/geojson-political-indonesia`. Lisensi GADM membolehkan pemakaian akademik/non-komersial; untuk pemakaian komersial perlu izin GADM.

## Pemantau BI Rate (hampir real time)

- Sumber: tabel **BI Rate** bulanan di Web API BPS (domain `0000`, variabel `379`). Bank Indonesia tidak menyediakan API publik resmi.
- Di Vercel, `api/bi-rate.js` (fungsi serverless) mengambil data langsung dari BPS dan menyimpannya di cache CDN selama 1 jam. Halaman yang sedang terbuka juga memeriksa ulang setiap 30 menit.
- **Wajib**: tambahkan `BPS_API_KEY` di Vercel → Project → Settings → Environment Variables, lalu redeploy. Tanpa itu, dashboard memakai cadangan `biRate` di `public/data/bps-diy.json`, yang diperbarui oleh workflow GitHub setiap hari.
- Saat `npm run dev` / `npm run preview`, endpoint yang sama ditiru oleh `vite.config.js` memakai `.env`.
- Batasan: perubahan baru muncul setelah BPS memperbarui tabelnya, bukan seketika saat pengumuman RDG BI.

## Struktur

```
index.html              tata letak dashboard
src/styles.css          tema Sogan & Nila (terang/malam)
src/main.js             render grafik (ECharts) & interaksi
src/data.js             pemuatan data, format angka, kalender pasaran
src/insights.js         generator wawasan otomatis
scripts/sync-bps.mjs    penarik data Web API BPS
lib/bi-rate.mjs         pengambil BI Rate bulanan (dipakai API, dev server, sync)
api/bi-rate.js          fungsi serverless Vercel GET /api/bi-rate
config/indicators.json  daftar indikator & aturan pemilihan
public/data/            data JSON yang dibaca dashboard
```
