"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<{ rawValue?: string }[]>;
}

interface CameraScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

export function CameraScannerModal({ open, onClose, onDetected }: CameraScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState("");
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let rafId = 0;

    const stopStream = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    const start = async () => {
      setError("");
      type BDCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;
      let BD = (window as unknown as { BarcodeDetector?: BDCtor }).BarcodeDetector;
      if (!BD) {
        // Browser tidak mendukung BarcodeDetector bawaan: pakai polyfill (ZXing).
        try {
          const mod = await import("barcode-detector/ponyfill");
          BD = mod.BarcodeDetector as unknown as BDCtor;
        } catch {
          BD = undefined;
        }
      }
      if (!active) return;
      if (!BD) {
        setSupported(false);
        return;
      }
      setSupported(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const detector = new BD({
          formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e", "qr_code"],
        });
        const tick = async () => {
          if (!active || !videoRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const codes = await detector.detect(videoRef.current);
              const val = codes.find((c) => c.rawValue)?.rawValue;
              if (val) {
                stopStream();
                onDetected(val);
                onClose();
                return;
              }
            }
          } catch {
            /* abaikan frame error */
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setError("Kamera tidak dapat diakses. Pastikan izin kamera diberikan atau gunakan USB Barcode Scanner.");
      }
    };

    start();
    return () => {
      active = false;
      stopStream();
    };
  }, [open, onClose, onDetected]);

  return (
    <Modal open={open} onClose={onClose} title="Scan Barcode Kamera" subtitle="Arahkan kamera ke barcode produk">
      {!supported ? (
        <div className="space-y-3 py-4 text-center">
          <Camera className="mx-auto h-10 w-10 text-[#B58476]" />
          <p className="text-sm font-medium text-[#2D1E1A]">Pemindai kamera tidak dapat dimuat di browser ini.</p>
          <p className="text-xs text-[#75625C]">Silakan gunakan USB Barcode Scanner pada kolom scan (pintasan F2).</p>
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </div>
      ) : error ? (
        <div className="space-y-3 py-4 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <Button variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="overflow-hidden rounded-xl border border-[#E6DDD6] bg-black">
            <video ref={videoRef} className="aspect-video w-full object-cover" playsInline muted />
          </div>
          <p className="text-center text-xs text-[#75625C]">Mendukung EAN-13, EAN-8, Code 128, Code 39, UPC-A, UPC-E, dan QR Code.</p>
        </div>
      )}
    </Modal>
  );
}
