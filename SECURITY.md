# 🛡️ Kebijakan Keamanan (Security Policy)

Keamanan informasi dan kerahasiaan data transaksi, data produk, serta operasional petshop adalah prioritas utama dalam pengembangan sistem **Aurora Vetcare — Kasir & Manajemen Petshop**.

Aplikasi ini dirancang dengan mematuhi prinsip pengembangan aman (*secure development*), **Undang-Undang Perlindungan Data Pribadi (UU PDP No. 27 Tahun 2022)**, serta standar enkripsi modern.

---

## 📦 Versi yang Didukung

Pembaruan keamanan dan perbaikan celah (*security patches*) aktif diberikan untuk versi berikut:

| Versi | Status Keamanan |
| :--- | :--- |
| **v0.1.x** | ✅ Didukung Penuh (*Active Security Support*) |
| < 0.1.0 | ❌ Tidak Didukung |

---

## 🔒 Lapisan Keamanan Bawaan (Built-in Security Layers)

1. **Keamanan Sesi & Kunci Layar PIN**:
   * Sesi dilindungi cookie terenkripsi (`SESSION_SECRET`) dengan masa berlaku terbatas (`SESSION_COOKIE_MAX_AGE`).
   * Penguncian layar otomatis (`AUTO_LOCK_MINUTES`) dan pembatasan percobaan PIN (`PIN_MAX_ATTEMPTS`, `PIN_LOCKOUT_MINUTES`).
2. **Validasi & Integritas Data**:
   * Validasi skema input menggunakan `zod` di sisi client maupun server/API routes.
   * Hashing kredensial/PIN menggunakan `bcryptjs`.
3. **Konfigurasi Environment**:
   * Kunci rahasia (`SESSION_SECRET`, kredensial admin Firebase) disimpan di `.env.local` dan tidak pernah di-commit ke repositori.

---

## 🚨 Melaporkan Celah Keamanan (Reporting a Vulnerability)

Jika Anda menemukan kerentanan atau celah keamanan (*security vulnerability*) dalam sistem ini:

> [!CAUTION]
> **JANGAN** membuat laporan publik melalui GitHub Issues terbuka demi melindungi pengguna sistem.

Silakan kirimkan laporan celah keamanan secara privat dan bertanggung jawab (*Responsible Disclosure*) melalui:

* **Email Penanggung Jawab Keamanan**: `ardhikayanuar58@gmail.com`
* **Subjek Email**: `[SECURITY VULNERABILITY] - Aurora Vetcare Kasir Petshop`

### Informasi yang Wajib Disertakan:
1. Deskripsi mendalam mengenai celah keamanan yang ditemukan.
2. Langkah-langkah detail atau *proof-of-concept (PoC)* untuk mereproduksi masalah.
3. Estimasi potensi dampak terhadap data transaksi atau operasional petshop.

Tim pengembang akan merespons laporan dalam waktu **1x24 jam** dan segera merilis perbaikan (*patch*).

---

Terima kasih atas kerja sama Anda dalam menjaga keamanan ekosistem aplikasi kasir petshop.
**Yanuar Ardhika Rahmadhani Ubaidillah (@ardhikaxx)**
