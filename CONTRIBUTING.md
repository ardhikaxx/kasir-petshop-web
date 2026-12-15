# 🤝 Panduan Kontribusi (Contributing Guidelines)

Terima kasih atas minat Anda pada proyek **Aurora Vetcare — Kasir & Manajemen Petshop**!

Aplikasi ini dikelola dan dirancang oleh **Yanuar Ardhika Rahmadhani Ubaidillah (@ardhikaxx)**.

---

## 📌 Prinsip & Kebijakan Hak Cipta

1. **Kepemilikan Kode**: Proyek ini dikembangkan dan dikelola atas nama **Yanuar Ardhika Rahmadhani Ubaidillah (@ardhikaxx)**.
2. **Larangan Plagiarisme**: Dilarang keras menghapus watermark, metadata hak cipta, atau mengubah *author attribution* yang tertanam dalam sistem.
3. Kontribusi dilakukan melalui *pull request*; dengan mengirimkan kontribusi, Anda menyatakan bahwa kode tersebut adalah karya Anda sendiri.

---

## 🛠️ Standar Pengembangan Kode (Code Standards)

* **Bahasa & Framework**: TypeScript 5.x, Next.js 16.5 (App Router), dan React 19.3.
* **Linting & Typecheck**: Pastikan `npm run lint` dan `npm run typecheck` lolos tanpa error sebelum membuat *pull request*.
* **Validasi Data**: Gunakan `zod` untuk validasi input/skema data dengan pesan yang jelas dalam Bahasa Indonesia.
* **Bahasa Antarmuka**: Seluruh label UI dan pesan validasi menggunakan **Bahasa Indonesia**.
* **Frontend**: Gunakan Tailwind CSS v4, `lucide-react`, dan `sweetalert2` sesuai konvensi yang ada. Hindari penggunaan `alert()`, `confirm()`, atau `prompt()` bawaan browser.
* **Testing**: Sertakan atau perbarui unit/integration test dengan Vitest (`npm run test`) untuk perubahan logika bisnis.

---

## 🌿 Alur Kerja Git (Git Workflow)

1. **Fork & Clone Repository**:
   ```bash
   git clone https://github.com/ardhikaxx/kasir-petshop-web.git
   cd kasir-petshop-web
   ```

2. **Buat Branch Fitur / Perbaikan**:
   * `feat/nama-fitur` (untuk fitur baru)
   * `fix/nama-bug` (untuk perbaikan bug)
   * `docs/nama-dokumentasi` (untuk dokumentasi)

   ```bash
   git checkout -b feat/modul-baru
   ```

3. **Format Commit Message**:
   Gunakan konvensi [Conventional Commits](https://www.conventionalcommits.org/) dengan deskripsi berbahasa Indonesia:
   * `feat: penambahan laporan stok bulanan`
   * `fix: perbaikan perhitungan kembalian kasir`
   * `docs: perbaikan panduan instalasi`

4. **Kirim Pull Request**:
   * Satu PR berfokus pada satu perubahan logis.
   * Sertakan deskripsi perubahan, alasan, dan bukti verifikasi lolos (`npm run lint`, `npm run typecheck`, `npm run test`).
   * PR akan ditinjau oleh maintainer sebelum digabungkan.

---

## 🐞 Melaporkan Bug

* Gunakan [GitHub Issues](https://github.com/ardhikaxx/kasir-petshop-web/issues) dengan template yang tersedia.
* Sertakan versi Node.js/Next.js, langkah reproduksi, dan perilaku yang diharapkan.
* Untuk celah keamanan, **jangan** gunakan Issues — ikuti [SECURITY.md](./SECURITY.md).

---

Terima kasih telah membantu proyek ini berkembang!

**Yanuar Ardhika Rahmadhani Ubaidillah (@ardhikaxx)**
