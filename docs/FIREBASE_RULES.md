# Konfigurasi Firebase Realtime Database Security Rules — AURORA VETCARE

Aplikasi **AURORA VETCARE** mengakses Firebase Realtime Database melalui **Next.js Route Handlers (server-side)** menggunakan **Firebase Admin SDK** (`FIREBASE_SERVICE_ACCOUNT`) atau fallback Firebase JS SDK.

Di sisi browser, aplikasi hanya berlangganan node ringan (`system/revisions` dan `.info/connected`) untuk sinkronisasi real-time.

## Security Rules yang Direkomendasikan (Produksi)

Saat menggunakan **Firebase Admin SDK** di server (yang otomatis melewati Security Rules dengan hak akses service account), kunci seluruh akses tulis publik dan batasi pembacaan klien hanya ke `system/revisions`:

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "system": {
      "revisions": {
        ".read": true,
        ".write": false
      }
    },
    "categories": {
      ".indexOn": ["type", "name", "slug", "created_at"]
    },
    "products": {
      ".indexOn": ["is_active", "category_id", "sku", "barcode", "name", "updated_at"]
    },
    "services": {
      ".indexOn": ["is_active", "category_id", "code", "name", "updated_at"]
    },
    "stock_movements": {
      ".indexOn": ["product_id", "type", "created_at"]
    },
    "transactions": {
      ".indexOn": ["transaction_number", "transaction_date", "status", "payment_method", "created_at"]
    },
    "transaction_items": {
      ".indexOn": ["transaction_id", "transaction_date", "product_id", "service_id", "status"]
    },
    "capital_expenses": {
      ".indexOn": ["expense_date", "category", "payment_method", "created_at"]
    }
  }
}
```

## Cara Mengaktifkan Firebase Admin SDK

1. Buka **Firebase Console → Project Settings → Service Accounts → Generate new private key**.
2. Simpan isi JSON-nya pada environment variable server `FIREBASE_SERVICE_ACCOUNT` di `.env.local` (satu baris JSON).
3. **Jangan pernah** menggunakan prefix `NEXT_PUBLIC_` untuk `FIREBASE_SERVICE_ACCOUNT` atau `SESSION_SECRET`.
