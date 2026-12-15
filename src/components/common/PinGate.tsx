"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { FEATURE_LABEL, type FeatureKey } from "@/types";
import { apiGet, apiPost, ApiClientError } from "@/lib/api/client";
import { LoadingSkeleton } from "@/components/ui/States";

interface PinGateProps {
  feature: FeatureKey;
  children: React.ReactNode;
}

export function PinGate({ feature, children }: PinGateProps) {
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const [digits, setDigits] = useState(["", "", "", ""]);
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [autoLockMs, setAutoLockMs] = useState(5 * 60_000);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const checkStatus = useCallback(async () => {
    try {
      const res = await apiGet<{ unlocked_feature: FeatureKey | null; auto_lock_ms: number }>("/api/pin/status");
      setAutoLockMs(res.auto_lock_ms || 5 * 60_000);
      setUnlocked(res.unlocked_feature === feature);
    } catch {
      setUnlocked(false);
    }
  }, [feature]);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  // Auto-lock setelah tidak aktif selama periode tertentu (default 5 menit)
  useEffect(() => {
    if (!unlocked) return;
    const resetTimer = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(async () => {
        await apiPost("/api/pin/lock").catch(() => undefined);
        setUnlocked(false);
        setDigits(["", "", "", ""]);
        window.dispatchEvent(new Event("aurora:pin-changed"));
      }, autoLockMs);
    };
    resetTimer();
    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [unlocked, autoLockMs]);

  useEffect(() => {
    if (unlocked === false) {
      setTimeout(() => inputsRef.current[0]?.focus(), 50);
    }
  }, [unlocked]);

  const submitPin = async (pin: string) => {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await apiPost("/api/pin/verify", { feature, pin });
      setUnlocked(true);
      setDigits(["", "", "", ""]);
      window.dispatchEvent(new Event("aurora:pin-changed"));
    } catch (e) {
      const msg = e instanceof ApiClientError ? e.message : "PIN tidak valid";
      setError(msg);
      setDigits(["", "", "", ""]);
      setTimeout(() => inputsRef.current[0]?.focus(), 50);
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (idx: number, val: string) => {
    const clean = val.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[idx] = "";
      setDigits(next);
      return;
    }
    if (clean.length > 1) {
      const chars = clean.slice(0, 4).split("");
      const next = ["", "", "", ""];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setDigits(next);
      if (chars.length === 4) submitPin(next.join(""));
      else inputsRef.current[chars.length]?.focus();
      return;
    }
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    setError("");
    if (idx < 3) {
      inputsRef.current[idx + 1]?.focus();
    } else if (next.every((d) => d.length === 1)) {
      submitPin(next.join(""));
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      const next = [...digits];
      next[idx - 1] = "";
      setDigits(next);
      inputsRef.current[idx - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
    if (!pasted) return;
    const next = ["", "", "", ""];
    pasted.split("").forEach((c, i) => {
      next[i] = c;
    });
    setDigits(next);
    if (pasted.length === 4) submitPin(next.join(""));
    else inputsRef.current[pasted.length]?.focus();
  };

  if (unlocked === null) {
    return <LoadingSkeleton rows={6} />;
  }

  if (!unlocked) {
    return (
      <div className="relative min-h-[70vh] overflow-hidden rounded-xl">
        {/* Background skeleton yang diburamkan; data sensitif tidak dirender sebelum PIN tervalidasi */}
        <div className="pointer-events-none select-none blur-sm opacity-45" aria-hidden="true">
          <LoadingSkeleton rows={8} />
        </div>

        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#DDD2C9] bg-white p-6 shadow-md">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#8C5647]/10 text-[#8C5647]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-center text-base font-semibold text-[#2D1E1A]">Akses Terproteksi PIN</h2>
            <p className="mt-1 text-center text-xs text-[#75625C]">
              Masukkan PIN 4 digit untuk membuka menu <strong className="text-[#2D1E1A]">{FEATURE_LABEL[feature]}</strong>
            </p>

            <div className="mt-5 flex items-center justify-center gap-2.5">
              {digits.map((d, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    inputsRef.current[idx] = el;
                  }}
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  maxLength={1}
                  value={d}
                  disabled={submitting}
                  onChange={(e) => handleChange(idx, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(idx, e)}
                  onPaste={handlePaste}
                  aria-label={`Digit PIN ${idx + 1}`}
                  className="h-12 w-12 rounded-xl border border-[#DDD2C9] bg-[#FAF8F5] text-center font-mono text-lg font-bold text-[#2D1E1A] focus:border-[#8C5647] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8C5647]/20"
                />
              ))}
            </div>

            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-[#75625C] hover:text-[#2D1E1A]"
              >
                {showPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
              </button>
            </div>

            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-center text-xs font-medium text-red-700">{error}</p>}
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
