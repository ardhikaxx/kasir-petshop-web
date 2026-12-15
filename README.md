# 🐾 Aurora Vetcare — Kasir & Manajemen Petshop

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Firebase](https://img.shields.io/badge/Firebase-RTDB-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com)
[![Vitest](https://img.shields.io/badge/Tested%20with-Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev)
[![Author](https://img.shields.io/badge/Author-Yanuar%20Ardhika%20Rahmadhani%20Ubaidillah-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/ardhikaxx)

Aplikasi **Aurora Vetcare — Kasir & Manajemen Petshop** adalah sistem Point of Sale (POS) dan manajemen operasional petshop berbasis web modern (Next.js App Router + PWA). Dirancang untuk operasional harian kasir petshop secara cepat dan praktis: transaksi POS dengan pemindai barcode, manajemen produk & kategori, inventaris & stok, layanan jasa petshop, pencatatan pengeluaran, laporan keuangan, cetak struk thermal, serta penguncian layar berbasis PIN.

---

## ✨ Fitur Utama

### 1. 🧾 Kasir / Point of Sale (POS)
- Antarmuka kasir cepat dengan pencarian produk, filter kategori, dan dukungan **pemindai barcode** (`barcode-detector`).
- Dukungan item **produk** maupun **jasa/layanan** dalam satu keranjang transaksi.
- Kalkulasi subtotal, diskon, total, dan kembalian otomatis.
- Cetak struk thermal / PDF (`jspdf` & `printer-helper`) serta tombol cetak ulang pada riwayat transaksi.

### 2. 📦 Manajemen Produk, Kategori & Inventaris
- CRUD produk dan kategori dengan harga modal/jual, satuan, serta pelacakan stok.
- Penyederhanaan input modal per pcs pada halaman inventaris.
- Pemantauan stok masuk/keluar dan status ketersediaan barang.

### 3. 🛁 Layanan & Jasa Petshop
- Katalog layanan jasa (grooming, penitipan, konsultasi, dll.) yang terintegrasi langsung ke halaman kasir.

### 4. 💸 Pengeluaran & Laporan Operasional
- Pencatatan pengeluaran operasional dengan input nominal berformat pemisah ribuan.
- Dashboard ringkasan dan laporan transaksi/keuangan dengan visualisasi grafik (`recharts`).
- Riwayat transaksi lengkap dengan modal detail dan fitur cetak ulang struk.

### 5. 🔐 Keamanan Sesi & Kunci Layar PIN
- Proteksi sesi menggunakan cookie terenkripsi (`SESSION_SECRET`) dan penguncian layar otomatis berbasis PIN (`PIN_DEFAULT`, `PIN_MAX_ATTEMPTS`, `PIN_LOCKOUT_MINUTES`, `AUTO_LOCK_MINUTES`).
- Halaman `pin-unlock` untuk membuka kembali sesi kasir tanpa harus login ulang dari awal.

### 6. 📱 Progressive Web App (PWA) & Backup
- Mendukung instalasi sebagai aplikasi desktop/mobile (PWA) lengkap dengan modal install.
- Fitur backup & restore data operasional.

---

## 🛠️ Tech Stack & Dependensi

* **Framework**: Next.js 16.5.1 (App Router) & React 19.3
* **Bahasa**: TypeScript 5.x
* **Styling**: Tailwind CSS v4.3, Lucide React Icons, SweetAlert2
* **Database**: Firebase Realtime Database (`firebase` & `firebase-admin`)
* **Utilitas**: `zod` (validasi), `bcryptjs` (hashing), `jspdf` (ekspor/struk PDF), `recharts` (grafik), `barcode-detector`
* **Testing & Linting**: Vitest 5.1, ESLint 10

---

## ⚙️ Panduan Instalasi & Menjalankan Aplikasi

### 1. Kloning Repositori
```bash
git clone https://github.com/ardhikaxx/kasir-petshop-web.git
cd kasir-petshop-web
```

### 2. Install Dependensi
```bash
npm install
```

### 3. Konfigurasi Environment (`.env.local`)
Salin file `.env.example` menjadi `.env.local`:
```bash
cp .env.example .env.local
```
Sesuaikan konfigurasi Firebase Realtime Database dan keamanan sesi pada `.env.local`:
```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_DATABASE_URL=...
SESSION_SECRET=ganti-dengan-string-acak-minimal-32-karakter
PIN_DEFAULT=2121
NEXT_PUBLIC_APP_NAME=AURORA VETCARE
NEXT_PUBLIC_BASE_URL=http://localhost:3000
```

### 4. Jalankan Server Development
```bash
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000) di browser Anda.

### 5. Perintah Lainnya
```bash
npm run build      # Build produksi
npm run start      # Jalankan server produksi
npm run lint       # Cek ESLint
npm run typecheck  # Cek TypeScript (tsc --noEmit)
npm run test       # Jalankan unit/integration test dengan Vitest
```

---

## 💖 Dukungan & Donasi

Jika proyek **Aurora Vetcare — Kasir & Manajemen Petshop** ini bermanfaat bagi Anda dan telah menghemat banyak jam kerja Anda, Anda dapat menunjukkan apresiasi dengan memberikan traktiran kopi (donasi) melalui pemindaian kode QRIS di bawah ini:

<p align="center">
  <img src="./qris.png" alt="QRIS Donasi" width="300"/>
</p>

> Donasi sepenuhnya bersifat sukarela dan tidak mengikat. Aplikasi tetap dapat digunakan secara utuh tanpa donasi.

---

## 📚 Dokumentasi Terkait

* [`CHANGELOG.md`](./CHANGELOG.md) — Riwayat perubahan dan rilis.
* [`CONTRIBUTING.md`](./CONTRIBUTING.md) — Panduan kontribusi dan standar kode.
* [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md) — Pedoman perilaku komunitas.
* [`SECURITY.md`](./SECURITY.md) — Kebijakan keamanan dan pelaporan celah.
* [`SUPPORT.md`](./SUPPORT.md) — Kanal bantuan teknis dan layanan kustomisasi.
* [`CITATION.md`](./CITATION.md) — Format sitasi karya ilmiah.

---

## 👨‍💻 Pengembang & Hak Cipta

Dirancang dan dikembangkan dengan penuh dedikasi oleh:
**[Yanuar Ardhika Rahmadhani Ubaidillah (@ardhikaxx)](https://github.com/ardhikaxx)**
*Lead Software Architect & Maintainer*
