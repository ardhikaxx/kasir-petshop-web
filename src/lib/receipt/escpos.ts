import type { ReceiptLine } from "./text";

const ESC = 0x1b;
const GS = 0x1d;

/** Perintah ESC/POS yang dipakai aplikasi. */
export const ESCPOS = {
  init: [ESC, 0x40],
  alignLeft: [ESC, 0x61, 0],
  alignCenter: [ESC, 0x61, 1],
  boldOn: [ESC, 0x45, 1],
  boldOff: [ESC, 0x45, 0],
  sizeNormal: [GS, 0x21, 0x00],
  sizeDouble: [GS, 0x21, 0x11],
  /** GS V B 0 — potong kertas (feed + partial cut) */
  cut: [GS, 0x56, 0x42, 0x00],
  /** ESC p 0 25 250 — buka laci kas (pin 0, on 25*2ms, off 250*2ms) */
  drawer: [ESC, 0x70, 0x00, 25, 250],
};

function ascii(text: string): number[] {
  const out: number[] = [];
  for (const ch of text.normalize("NFKD")) {
    const c = ch.charCodeAt(0);
    if (c >= 0x20 && c < 0x7f) out.push(c);
    else if (c === 0x0a) out.push(0x0a);
    else if (c >= 0x300 && c <= 0x36f) continue; // tanda diakritik
    else out.push(0x3f);
  }
  return out;
}

export interface EscPosOptions {
  autoCut: boolean;
  cashDrawer: boolean;
}

export function buildEscPos(lines: ReceiptLine[], opts: EscPosOptions): Uint8Array {
  const b: number[] = [...ESCPOS.init, ...ESCPOS.alignLeft];
  if (opts.cashDrawer) b.push(...ESCPOS.drawer);
  for (const l of lines) {
    if (l.bold) b.push(...ESCPOS.boldOn);
    b.push(...ascii(l.text), 0x0a);
    if (l.bold) b.push(...ESCPOS.boldOff);
  }
  b.push(0x0a, 0x0a, 0x0a);
  if (opts.autoCut) b.push(...ESCPOS.cut);
  return Uint8Array.from(b);
}

/** Cetak uji printer. */
export function buildTestPage(storeName: string, width: number, opts: EscPosOptions): Uint8Array {
  const lines: ReceiptLine[] = [
    { text: storeName.slice(0, width), bold: true },
    { text: "TES CETAK PRINTER" },
    { text: "-".repeat(width) },
    { text: "Jika Anda membaca ini, printer" },
    { text: "terhubung dengan baik." },
    { text: "0123456789ABCDEFGHIJKLMNOPQRSTUV".slice(0, width) },
    { text: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC" },
  ];
  return buildEscPos(lines, opts);
}
