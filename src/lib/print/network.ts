import "server-only";
import net from "node:net";
import { AppError, badRequest } from "@/lib/errors";

/** Hanya izinkan alamat jaringan lokal (printer LAN) agar server tidak dapat dipakai sebagai proxy SSRF. */
export function validatePrinterAddress(ip: string, portStr: string): { host: string; port: number } {
  const host = ip.trim();
  const port = Number(portStr);
  if (!host) throw badRequest("Alamat IP printer belum diisi");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw badRequest("Port printer tidak valid (1-65535)");
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) throw badRequest("Alamat IP printer tidak valid (gunakan IPv4, mis. 192.168.1.100)");
  const [a, b, c, d] = m.slice(1).map(Number);
  if ([a, b, c, d].some((n) => n > 255)) throw badRequest("Alamat IP printer tidak valid");
  const isPrivate = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a === 127;
  if (!isPrivate) throw badRequest("Alamat printer harus berada di jaringan lokal (10.x, 172.16-31.x, 192.168.x)");
  return { host, port };
}

/** Kirim byte ESC/POS ke printer thermal LAN/WiFi lewat TCP (dari server, bukan browser). */
export function sendToNetworkPrinter(host: string, port: number, data: Uint8Array, timeoutMs = 5000): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let settled = false;
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve();
    };
    socket.setTimeout(timeoutMs);
    socket.once("timeout", () => done(new AppError(`Printer ${host}:${port} tidak merespons. Periksa IP, port, dan kabel/WiFi printer.`, 504, "PRINTER_TIMEOUT")));
    socket.once("error", (e) => done(new AppError(`Tidak dapat terhubung ke printer ${host}:${port} (${(e as NodeJS.ErrnoException).code ?? "error"}).`, 502, "PRINTER_UNREACHABLE")));
    socket.connect(port, host, () => {
      socket.write(Buffer.from(data), (err) => {
        if (err) return done(err);
        socket.end(() => done());
      });
    });
  });
}
