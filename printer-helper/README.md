# Windows RAW Print Helper — AURORA VETCARE

Browser tidak memiliki akses langsung ke Windows Print Spooler (`winspool.drv`). Untuk menggunakan mode **Windows RAW Printing** (printer thermal USB / Bluetooth yang terinstal di Windows), jalankan helper lokal ini pada komputer kasir.

## Cara Menjalankan

Buka PowerShell di folder `printer-helper` dan jalankan:

```powershell
powershell -ExecutionPolicy Bypass -File .\server.ps1
```

Helper akan berjalan di `http://127.0.0.1:9199` dengan endpoint:
- `GET /printers` — mengembalikan daftar printer Windows yang terpasang.
- `POST /print` — menerima `{ "printer": "<Nama Printer>", "data_base64": "<ESC/POS Base64>" }` dan mengirimnya langsung ke `winspool.drv` (`OpenPrinter`, `StartDocPrinter`, `WritePrinter`).
