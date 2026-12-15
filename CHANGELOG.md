# 📋 Changelog

Semua perubahan penting dan riwayat pengembangan proyek **Aurora Vetcare — Kasir & Manajemen Petshop** didokumentasikan dalam file ini.

Format pencatatan mengacu pada [Keep a Changelog](https://keepachangelog.com/id/1.0.0/) dan mematuhi [Semantic Versioning (SemVer)](https://semver.org/).

---

## [0.1.0] - 2026-12-16
### 🚀 Rilis Awal (Initial Release)
Dikembangkan oleh **Yanuar Ardhika Rahmadhani Ubaidillah (@ardhikaxx)**.

### ✨ Added (Fitur Baru)
- **Kasir / Point of Sale (POS)**:
  - Antarmuka kasir cepat dengan pencarian produk, filter kategori, dan pemindai barcode (`barcode-detector`).
  - Dukungan item produk dan layanan jasa dalam satu transaksi, diskon, serta kalkulasi kembalian otomatis.
  - Cetak struk thermal / PDF (`jspdf` & `printer-helper`) dan fitur detail serta cetak ulang pada riwayat transaksi.
- **Manajemen Produk, Kategori & Inventaris**:
  - CRUD produk dan kategori, pelacakan stok, serta penyederhanaan input modal per pcs pada halaman inventaris.
- **Layanan & Pengeluaran**:
  - Katalog layanan jasa petshop terintegrasi ke POS.
  - Pencatatan pengeluaran operasional dengan input nominal berformat pemisah ribuan.
- **Dashboard & Laporan**:
  - Ringkasan penjualan, grafik analitik (`recharts`), dan laporan transaksi.
- **Keamanan & Pengaturan**:
  - Proteksi sesi berbasis cookie terenkripsi dan penguncian layar PIN (`pin-unlock`, `PIN_MAX_ATTEMPTS`, `AUTO_LOCK_MINUTES`).
  - Perbaikan tombol uji cetak dan input modal awal pada halaman pengaturan.
- **PWA & Backup**:
  - Dukungan Progressive Web App (PWA) dengan modal instalasi dan fitur backup data.
- **Dokumentasi**:
  - `README.md` (fitur, instalasi, tech stack, dan QRIS donasi), `CHANGELOG.md`, `CITATION.md`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`, dan `SUPPORT.md`.

---

[0.1.0]: https://github.com/ardhikaxx/kasir-petshop-web/releases/tag/v0.1.0
