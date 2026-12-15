"use client";

const HELPER_URL = "http://127.0.0.1:9199";

export async function listWindowsPrinters(): Promise<string[]> {
  const res = await fetch(`${HELPER_URL}/printers`, { method: "GET" });
  if (!res.ok) throw new Error("Helper Windows RAW Print tidak merespons");
  const data = (await res.json()) as { printers?: string[] };
  return data.printers ?? [];
}

export async function printWindowsRaw(printerName: string, escposBytes: Uint8Array): Promise<void> {
  const b64 = btoa(String.fromCharCode(...escposBytes));
  const res = await fetch(`${HELPER_URL}/print`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ printer: printerName, data_base64: b64 }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error || "Gagal mencetak melalui Windows RAW Helper");
  }
}
