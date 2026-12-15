import "server-only";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { getApp, getApps, initializeApp } from "firebase/app";
import { getDownloadURL, getStorage, ref as sref, uploadBytes } from "firebase/storage";
import { badRequest } from "@/lib/errors";
import { settingsRepo } from "@/repositories/settings";
import { withTimeout } from "@/lib/db/types";

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const TYPES: Record<string, { ext: string; mime: string }> = {
  "image/png": { ext: "png", mime: "image/png" },
  "image/jpeg": { ext: "jpg", mime: "image/jpeg" },
  "image/webp": { ext: "webp", mime: "image/webp" },
  "image/svg+xml": { ext: "svg", mime: "image/svg+xml" },
};

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

function sniff(buf: Buffer): string | null {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  const head = buf.subarray(0, 512).toString("utf8").trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "image/svg+xml";
  return null;
}

/** Simpan logo: Firebase Storage bila diizinkan, selain itu direktori server yang aman. URL disimpan di settings. */
export async function saveLogo(file: File): Promise<{ url: string; storage: "firebase-storage" | "server-disk" }> {
  if (file.size > LOGO_MAX_BYTES) throw badRequest("Ukuran logo maksimal 2MB");
  const declared = TYPES[file.type];
  if (!declared) throw badRequest("Format logo harus PNG, JPG, JPEG, WEBP, atau SVG");
  const buf = Buffer.from(await file.arrayBuffer());
  const real = sniff(buf);
  if (!real || real !== declared.mime) throw badRequest("Isi file tidak sesuai dengan format gambar yang dipilih");
  const name = `logo-${Date.now()}.${declared.ext}`;

  let url = "";
  let storage: "firebase-storage" | "server-disk" = "server-disk";
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (bucket && process.env.FIREBASE_STORAGE_UPLOAD !== "false") {
    try {
      const app =
        getApps().find((a) => a.name === "aurora-storage") ??
        initializeApp({ apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, storageBucket: bucket }, "aurora-storage");
      void getApp;
      const r = sref(getStorage(app), `store/${name}`);
      await withTimeout(uploadBytes(r, buf, { contentType: declared.mime }), 8000, "storage");
      url = await withTimeout(getDownloadURL(r), 8000, "storage");
      storage = "firebase-storage";
    } catch (e) {
      console.warn("[logo] Firebase Storage tidak tersedia, memakai penyimpanan server:", (e as Error).message);
    }
  }
  if (!url) {
    await mkdir(UPLOAD_DIR, { recursive: true });
    await writeFile(path.join(UPLOAD_DIR, name), buf);
    url = `/api/logo/${name}`;
  }
  await settingsRepo.update({ store_logo_url: url });
  return { url, storage };
}

export async function readLogoFile(name: string): Promise<{ data: Buffer; mime: string } | null> {
  if (!/^logo-\d+\.(png|jpg|webp|svg)$/.test(name)) return null;
  const ext = name.split(".").pop()!;
  const mime = Object.values(TYPES).find((t) => t.ext === ext)?.mime ?? "application/octet-stream";
  try {
    return { data: await readFile(path.join(UPLOAD_DIR, name)), mime };
  } catch {
    return null;
  }
}
