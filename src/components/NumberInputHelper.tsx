"use client";

import { useEffect } from "react";

/** Global: angka otomatis terpilih saat fokus, sehingga "0" langsung tertimpa saat mengetik. */
export default function NumberInputHelper() {
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      const el = e.target;
      if (el instanceof HTMLInputElement && el.type === "number") {
        setTimeout(() => el.select(), 0);
      }
    };
    const onWheel = () => {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement && el.type === "number") el.blur();
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("wheel", onWheel);
    };
  }, []);
  return null;
}
